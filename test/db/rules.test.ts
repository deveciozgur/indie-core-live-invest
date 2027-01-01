import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RPC_ERROR_CODES } from "@/types/database";
import { createTestDb, migrationFiles, type TestDb } from "./pglite";

/**
 * Yatırım, katılım ve engelleme kuralları — SQL'in kendisi (migration 001–009) bellek içi
 * bir Postgres'te sınanır. Canlı veritabanına dokunmaz. Eşzamanlılık burada yok
 * (`npm run stress`).
 */

const BUDGET = 1_000_000;
const FP_A = "v1:test-fingerprint-investor-a";
const FP_B = "v1:test-fingerprint-investor-b";
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";
const REQ_1 = "11111111-1111-4111-8111-111111111111";
const REQ_2 = "22222222-2222-4222-8222-222222222222";

let db: TestDb;
let s1: string;
let s2: string;

interface InvestorRow {
  investor_id: string;
  nickname: string;
  remaining_budget: number | bigint;
  total_invested: number | bigint;
  is_new: boolean;
  is_banned: boolean;
}
interface InvestRow {
  remaining_budget: number | bigint;
  total_invested: number | bigint;
  startup_total: number | bigint;
  investment_id: string;
}

const join = (fp: string, nick: string | null) =>
  db.one<InvestorRow>("select * from public.register_or_get_investor($1, $2)", [fp, nick]);

const INVEST = "select * from public.execute_investment_for_device($1, $2, $3, $4)";
/** Sunucu freni (aynı yatırımcıdan 100 ms içinde ikinci yatırım) testleri yavaşlatmasın. */
const cooldown = () => db.rows("update public.investors set last_invested_at = null where true");
async function invest(fp: string, startupId: string, amount: number, requestId: string | null = null) {
  await cooldown();
  return db.one<InvestRow>(INVEST, [fp, startupId, amount, requestId]);
}
const investError = async (fp: string, startupId: string, amount: number, requestId: string | null = null) => {
  await cooldown();
  return db.errorOf(INVEST, [fp, startupId, amount, requestId]);
};

const setConfig = (set: string) => db.rows(`update public.event_config set ${set} where id = 1`);
const config = () =>
  db.one<{
    stage_mode: string;
    registration_open: boolean;
    data_version: number;
    list_version: number;
    active_startup_id: string | null;
  }>("select stage_mode, registration_open, data_version, list_version, active_startup_id from public.event_config");
const raised = async (id: string) =>
  Number((await db.one<{ total_raised: number }>("select total_raised from public.startups where id = $1", [id])).total_raised);
const investor = async (fp: string) => {
  const r = await db.one<{ remaining_budget: number; total_invested: number; is_banned: boolean }>(
    "select remaining_budget, total_invested, is_banned from public.investors where device_fingerprint = $1",
    [fp],
  );
  return { remaining: Number(r.remaining_budget), invested: Number(r.total_invested), banned: r.is_banned };
};
const investments = (fp: string) =>
  db.rows<{ id: string; investor_nickname: string; amount: number; startup_id: string }>(
    `select x.id, x.investor_nickname, x.amount, x.startup_id
       from public.investments x join public.investors i on i.id = x.investor_id
      where i.device_fingerprint = $1 order by x.created_at, x.id`,
    [fp],
  );
const ban = (investorId: string, banned: boolean, voidInvestments: boolean) =>
  db.one<{ voided_count: number; voided_amount: number }>(
    "select * from public.admin_set_investor_banned($1, $2, $3)",
    [investorId, banned, voidInvestments],
  );

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.rows("select public.reset_event_data(true)");
  await db.rows("delete from public.startups where true");
  await db.rows("delete from public.error_events where true");
  await db.rows("delete from public.admin_login_attempts where true");
  await setConfig(
    "investment_scope = 'ALL_STARTUPS', initial_budget = 1000000, stage_mode = 'LOBBY_QR', active_startup_id = null, registration_open = true",
  );
  const created = await db.rows<{ id: string }>(
    "insert into public.startups (name, pitch_order) values ('Alfa', 1), ('Beta', 2) returning id",
  );
  [s1, s2] = created.map((r) => r.id);
});

describe("migration'lar", () => {
  it("001'den başlayarak boşluksuz numaralı ve hepsi yüklenmiş", () => {
    const files = migrationFiles();
    expect(files.length).toBeGreaterThanOrEqual(9);
    expect(files.map((f) => Number(f.slice(0, 3)))).toEqual(files.map((_, i) => i + 1));
  });

  it("SQL'in fırlattığı her hata kodu RPC_ERROR_CODES içinde tanımlı", async () => {
    const bodies = await db.rows<{ src: string }>(
      "select p.prosrc as src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'",
      [],
    );
    const raisedCodes = new Set(
      bodies.flatMap((b) => [...b.src.matchAll(/raise exception '([A-Z_]+)'/g)].map((m) => m[1])),
    );
    expect(raisedCodes.size).toBeGreaterThan(5);
    for (const code of raisedCodes) expect(RPC_ERROR_CODES).toContain(code);
  });
});

describe("katılım (register_or_get_investor)", () => {
  it("yeni cihaz başlangıç bütçesiyle kaydolur; aynı cihaz aynı kaydı geri alır", async () => {
    const first = await join(FP_A, "  Ayşe   Yılmaz ");
    expect(first).toMatchObject({ nickname: "Ayşe Yılmaz", is_new: true, is_banned: false });
    expect(Number(first.remaining_budget)).toBe(BUDGET);

    const again = await join(FP_A, "Başka Ad");
    expect(again).toMatchObject({ investor_id: first.investor_id, nickname: "Ayşe Yılmaz", is_new: false });
  });

  it("takma adsız çağrı yalnızca arar, kayıt açmaz", async () => {
    expect(await db.rows("select * from public.register_or_get_investor($1, null)", [FP_A])).toHaveLength(0);
    expect(await db.rows("select 1 from public.investors")).toHaveLength(0);
  });

  it("çok kısa cihaz kimliği reddedilir", async () => {
    expect(await db.errorOf("select * from public.register_or_get_investor($1, $2)", ["kisa", "Ali"])).toBe(
      "INVALID_FINGERPRINT",
    );
  });

  it("katılım kapalıyken yeni cihaz reddedilir, kayıtlı cihaz kaydını geri alır", async () => {
    const a = await join(FP_A, "Ayşe");
    await setConfig("registration_open = false");

    expect(await db.errorOf("select * from public.register_or_get_investor($1, $2)", [FP_B, "Bora"])).toBe(
      "REGISTRATION_CLOSED",
    );
    expect((await join(FP_A, "Ayşe")).investor_id).toBe(a.investor_id);
    // Kayıtlı yatırımcı katılım kapalıyken de yatırım yapabilir
    expect(Number((await invest(FP_A, s1, 1000)).remaining_budget)).toBe(BUDGET - 1000);
  });

  it.each(["VOTING_LOCKED", "LEADERBOARD_SUSPENSE", "LEADERBOARD_REVEAL"])(
    "%s moduna geçince katılım kendiliğinden kapanır ve PITCHING'e dönünce açılmaz",
    async (mode) => {
      await setConfig(`stage_mode = '${mode}'`);
      expect((await config()).registration_open).toBe(false);
      await setConfig("stage_mode = 'PITCHING'");
      expect((await config()).registration_open).toBe(false);
    },
  );

  it("PITCHING'e geçmek katılımı kapatmaz", async () => {
    await setConfig("stage_mode = 'PITCHING'");
    expect((await config()).registration_open).toBe(true);
  });
});

describe("yatırım (execute_investment_for_device)", () => {
  beforeEach(async () => {
    await join(FP_A, "Ayşe");
  });

  it("bakiyeden düşer, girişim toplamına ekler, yatırım satırını istek kimliğiyle yazar", async () => {
    const r = await invest(FP_A, s1, 250_000, REQ_1);
    expect(Number(r.remaining_budget)).toBe(750_000);
    expect(Number(r.total_invested)).toBe(250_000);
    expect(Number(r.startup_total)).toBe(250_000);
    expect(r.investment_id).toBe(REQ_1);

    expect(await raised(s1)).toBe(250_000);
    expect(await raised(s2)).toBe(0);
    expect(await investments(FP_A)).toMatchObject([{ id: REQ_1, investor_nickname: "Ayşe", startup_id: s1 }]);
  });

  it("bütçenin tamamı yatırılabilir, bir $IC fazlası reddedilir ve hiçbir şey değişmez", async () => {
    await invest(FP_A, s1, BUDGET);
    expect(await investor(FP_A)).toMatchObject({ remaining: 0, invested: BUDGET });

    expect(await investError(FP_A, s2, 1)).toBe("INSUFFICIENT_FUNDS");
    expect(await investor(FP_A)).toMatchObject({ remaining: 0, invested: BUDGET });
    expect(await raised(s2)).toBe(0);
    expect(await investments(FP_A)).toHaveLength(1);
  });

  it.each([0, -1, -250_000])("geçersiz tutar reddedilir: %d", async (amount) => {
    expect(await investError(FP_A, s1, amount)).toBe("INVALID_AMOUNT");
    expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET, invested: 0 });
  });

  it.each(["LOBBY_QR", "PITCHING"])("%s modunda yatırım açık", async (mode) => {
    await setConfig(`stage_mode = '${mode}'`);
    expect(await investError(FP_A, s1, 1000)).toBeNull();
  });

  it.each(["VOTING_LOCKED", "LEADERBOARD_SUSPENSE", "LEADERBOARD_REVEAL"])(
    "%s modunda yatırım kapalı ve bakiye değişmez",
    async (mode) => {
      await setConfig(`stage_mode = '${mode}'`);
      expect(await investError(FP_A, s1, 1000)).toBe("VOTING_CLOSED");
      expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET, invested: 0 });
      expect(await raised(s1)).toBe(0);
    },
  );

  it("\"yalnızca sahnedeki girişim\" kapsamında başka girişime yatırım reddedilir", async () => {
    await setConfig(`investment_scope = 'ACTIVE_ONLY', stage_mode = 'PITCHING', active_startup_id = '${s1}'`);
    expect(await investError(FP_A, s2, 1000)).toBe("STARTUP_NOT_ACTIVE");
    expect(await investError(FP_A, s1, 1000)).toBeNull();

    // Sahnede girişim yokken hiçbirine yatırım yapılamaz
    await setConfig("active_startup_id = null");
    expect(await investError(FP_A, s1, 1000)).toBe("STARTUP_NOT_ACTIVE");
    expect(await raised(s1)).toBe(1000);
  });

  it("kayıtsız cihaz yatırım yapamaz", async () => {
    expect(await investError(FP_B, s1, 1000)).toBe("INVESTOR_NOT_FOUND");
  });

  it("olmayan girişime yatırım reddedilir ve düşülen bakiye geri alınır", async () => {
    expect(await investError(FP_A, UNKNOWN_ID, 1000)).toBe("STARTUP_NOT_FOUND");
    expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET, invested: 0 });
    expect(await investments(FP_A)).toHaveLength(0);
  });

  it("100 ms içindeki ikinci yatırım sunucu freniyle reddedilir", async () => {
    await invest(FP_A, s1, 1000);
    await db.rows("update public.investors set last_invested_at = clock_timestamp() + interval '10 seconds' where true");
    expect(await db.errorOf(INVEST, [FP_A, s1, 1000, null])).toBe("RATE_LIMITED");
    expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET - 1000, invested: 1000 });
  });

  it("aynı istek kimliğiyle tekrar gelen yatırım ikinci kez ücret kesmez", async () => {
    const first = await invest(FP_A, s1, 300_000, REQ_1);
    const repeat = await invest(FP_A, s1, 300_000, REQ_1);

    expect(repeat.investment_id).toBe(first.investment_id);
    expect(Number(repeat.remaining_budget)).toBe(700_000);
    expect(Number(repeat.startup_total)).toBe(300_000);
    expect(await investor(FP_A)).toMatchObject({ remaining: 700_000, invested: 300_000 });
    expect(await raised(s1)).toBe(300_000);
    expect(await investments(FP_A)).toHaveLength(1);
  });

  it("tekrar, yatırım artık kapalıyken de hata vermeden güncel durumu döner", async () => {
    await invest(FP_A, s1, 300_000, REQ_1);
    await setConfig("stage_mode = 'VOTING_LOCKED'");
    const repeat = await invest(FP_A, s1, 300_000, REQ_1);
    expect(Number(repeat.remaining_budget)).toBe(700_000);
    expect(await investments(FP_A)).toHaveLength(1);
  });

  it("başka yatırımcının istek kimliği kullanılamaz", async () => {
    await join(FP_B, "Bora");
    await invest(FP_A, s1, 1000, REQ_1);
    expect(await investError(FP_B, s1, 1000, REQ_1)).toBe("INVALID_REQUEST");
    expect(await investor(FP_B)).toMatchObject({ remaining: BUDGET, invested: 0 });
  });

  it("defter tutarlı kalır: kalan + yatırılan = bütçe ve yatırımların toplamı = girişim toplamları", async () => {
    await join(FP_B, "Bora");
    await invest(FP_A, s1, 100_000, REQ_1);
    await invest(FP_A, s2, 50_000, REQ_2);
    await invest(FP_B, s1, 400_000);
    await investError(FP_B, s2, 700_000); // yetersiz bakiye

    for (const fp of [FP_A, FP_B]) {
      const i = await investor(fp);
      expect(i.remaining + i.invested).toBe(BUDGET);
    }
    expect(await raised(s1)).toBe(500_000);
    expect(await raised(s2)).toBe(50_000);
    const sums = await db.rows<{ startup_id: string; sum: number }>(
      "select startup_id, sum(amount) as sum from public.investments group by startup_id",
    );
    expect(Object.fromEntries(sums.map((r) => [r.startup_id, Number(r.sum)]))).toEqual({ [s1]: 500_000, [s2]: 50_000 });
  });
});

describe("engelleme (admin_set_investor_banned)", () => {
  let a: InvestorRow;

  beforeEach(async () => {
    a = await join(FP_A, "Ayşe");
    await join(FP_B, "Bora");
    await invest(FP_A, s1, 200_000, REQ_1);
    await invest(FP_A, s2, 100_000, REQ_2);
    await invest(FP_B, s1, 50_000);
  });

  it("engellenen yatırımcı yatırım yapamaz; engel kalkınca yapabilir", async () => {
    await ban(a.investor_id, true, false);
    expect(await investError(FP_A, s1, 1000)).toBe("INVESTOR_BANNED");
    expect((await join(FP_A, null)).is_banned).toBe(true);

    await ban(a.investor_id, false, false);
    expect(await investError(FP_A, s1, 1000)).toBeNull();
  });

  it("yatırımlar geçersiz kılınmadan engellenince tutarlar kalır, ad \"Gizli Melek\" olur; engel kalkınca ad geri gelir", async () => {
    const r = await ban(a.investor_id, true, false);
    expect(Number(r.voided_count)).toBe(0);
    expect(Number(r.voided_amount)).toBe(0);

    expect(await raised(s1)).toBe(250_000);
    expect(await investor(FP_A)).toMatchObject({ remaining: 700_000, invested: 300_000, banned: true });
    expect((await investments(FP_A)).map((x) => x.investor_nickname)).toEqual(["Gizli Melek", "Gizli Melek"]);
    expect((await investments(FP_B)).map((x) => x.investor_nickname)).toEqual(["Bora"]);

    await ban(a.investor_id, false, false);
    expect((await investments(FP_A)).map((x) => x.investor_nickname)).toEqual(["Ayşe", "Ayşe"]);
  });

  it("yatırımlar geçersiz kılınınca silinir, girişim toplamları düşer, bütçe iade edilir; başkasının yatırımı kalır", async () => {
    const r = await ban(a.investor_id, true, true);
    expect(Number(r.voided_count)).toBe(2);
    expect(Number(r.voided_amount)).toBe(300_000);

    expect(await investments(FP_A)).toHaveLength(0);
    expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET, invested: 0, banned: true });
    expect(await raised(s1)).toBe(50_000);
    expect(await raised(s2)).toBe(0);
    expect(await investments(FP_B)).toHaveLength(1);
    expect(await investor(FP_B)).toMatchObject({ remaining: 950_000, invested: 50_000 });
  });

  it("geçersiz kılınan yatırımın istek kimliği yeniden ücret kesmez: engelli yatırımcı reddedilir", async () => {
    await ban(a.investor_id, true, true);
    expect(await investError(FP_A, s1, 200_000, REQ_1)).toBe("INVESTOR_BANNED");
    expect(await raised(s1)).toBe(50_000);
  });

  it("engelli yatırımcı herkese açık sayılarda ve ödüllerde görünmez", async () => {
    const before = await db.one<{ investor_count: number }>("select * from public.get_event_stats(12)", [], "anon");
    expect(Number(before.investor_count)).toBe(2);

    await ban(a.investor_id, true, false);

    const stats = await db.one<{ investor_count: number; recent_joins: { nickname: string }[] }>(
      "select * from public.get_event_stats(12)",
      [],
      "anon",
    );
    expect(Number(stats.investor_count)).toBe(1);
    expect(stats.recent_joins.map((j) => j.nickname)).toEqual(["Bora"]);

    const awards = await db.one<{ whale: { nickname: string; amount: number }; most_generous: { nickname: string } }>(
      "select * from public.get_awards()",
      [],
      "anon",
    );
    expect(awards.whale).toMatchObject({ nickname: "Bora", amount: 50_000 });
    expect(awards.most_generous.nickname).toBe("Bora");
  });

  it("engelleme data_version'ı artırır, list_version'ı artırmaz (telefonlar yeniden çekmesin)", async () => {
    const before = await config();
    await ban(a.investor_id, true, true);
    const after = await config();
    expect(after.data_version).toBe(before.data_version + 1);
    expect(after.list_version).toBe(before.list_version);
  });

  it("olmayan yatırımcı için hata verir", async () => {
    expect(await db.errorOf("select * from public.admin_set_investor_banned($1, true, true)", [UNKNOWN_ID])).toBe(
      "INVESTOR_NOT_FOUND",
    );
  });
});

describe("ad değiştirme (admin_rename_investor)", () => {
  let a: InvestorRow;
  const rename = (id: string, nick: string) => db.errorOf("select public.admin_rename_investor($1, $2)", [id, nick]);

  beforeEach(async () => {
    a = await join(FP_A, "Ayşe");
    await invest(FP_A, s1, 1000);
  });

  it("yeni ad yatırım kayıtlarına da yansır", async () => {
    expect(await rename(a.investor_id, "  Yeni   Ad ")).toBeNull();
    expect((await join(FP_A, null)).nickname).toBe("Yeni Ad");
    expect((await investments(FP_A))[0].investor_nickname).toBe("Yeni Ad");
  });

  it("engelli yatırımcının adı değişse de herkese açık kopya gizli kalır", async () => {
    await ban(a.investor_id, true, false);
    expect(await rename(a.investor_id, "Yeni Ad")).toBeNull();
    expect((await investments(FP_A))[0].investor_nickname).toBe("Gizli Melek");
  });

  it("boş ad ve olmayan yatırımcı reddedilir", async () => {
    expect(await rename(a.investor_id, "   ")).toBe("INVALID_NICKNAME");
    expect(await rename(UNKNOWN_ID, "Ad")).toBe("INVESTOR_NOT_FOUND");
  });
});

describe("girişim listesi ve sıfırlama", () => {
  beforeEach(async () => {
    await join(FP_A, "Ayşe");
  });

  it("yatırım almış girişim silinemez; yatırımsız olan silinir", async () => {
    await invest(FP_A, s1, 1000);
    expect(await db.errorOf("delete from public.startups where id = $1", [s1])).toBe("STARTUP_HAS_INVESTMENTS");
    expect(await db.errorOf("delete from public.startups where id = $1", [s2])).toBeNull();
    expect(await db.rows("select 1 from public.startups")).toHaveLength(1);
    expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET - 1000, invested: 1000 });
  });

  it("liste değişince list_version ve data_version artar; yatırım ikisini de artırmaz", async () => {
    const v0 = await config();
    await invest(FP_A, s1, 1000);
    expect(await config()).toMatchObject({ data_version: v0.data_version, list_version: v0.list_version });

    await db.rows("update public.startups set tagline = 'yeni' where id = $1", [s1]);
    expect(await config()).toMatchObject({ data_version: v0.data_version + 1, list_version: v0.list_version + 1 });
  });

  it("sıralama tüm kimlikleri ister; eksik ya da yinelenen liste reddedilir", async () => {
    const reorder = (ids: string[]) => db.errorOf("select public.reorder_startups($1::uuid[])", [ids]);
    expect(await reorder([s1])).toBe("INVALID_ORDER");
    expect(await reorder([s1, s1])).toBe("INVALID_ORDER");
    expect(await reorder([s1, UNKNOWN_ID])).toBe("INVALID_ORDER");

    expect(await reorder([s2, s1])).toBeNull();
    const order = await db.rows<{ id: string }>("select id from public.startups order by pitch_order");
    expect(order.map((r) => r.id)).toEqual([s2, s1]);
  });

  it("sıfırlama (yatırımcılar kalır): yatırımlar silinir, bakiyeler ve sahne başa döner", async () => {
    await invest(FP_A, s1, 400_000);
    await setConfig(`stage_mode = 'LEADERBOARD_REVEAL', active_startup_id = '${s1}'`);
    const before = await config();

    await db.rows("select public.reset_event_data(false)");

    expect(await investor(FP_A)).toMatchObject({ remaining: BUDGET, invested: 0 });
    expect(await raised(s1)).toBe(0);
    expect(await db.rows("select 1 from public.investments")).toHaveLength(0);
    expect(await config()).toMatchObject({
      stage_mode: "LOBBY_QR",
      registration_open: true,
      active_startup_id: null,
      list_version: before.list_version + 1,
    });
  });

  it("sıfırlama (yatırımcılar silinir): yatırımcı kalmaz, girişimler durur", async () => {
    await invest(FP_A, s1, 400_000);
    await db.rows("select public.reset_event_data(true)");
    expect(await db.rows("select 1 from public.investors")).toHaveLength(0);
    expect(await db.rows("select 1 from public.startups")).toHaveLength(2);
    expect(await raised(s1)).toBe(0);
  });
});

describe("yetkiler (anon anahtarı = tarayıcı)", () => {
  beforeEach(async () => {
    await join(FP_A, "Ayşe");
    await invest(FP_A, s1, 1000);
  });

  it("herkese açık tabloları okur, yatırımcı tablosunu okuyamaz", async () => {
    expect(await db.rows("select 1 from public.event_config", [], "anon")).toHaveLength(1);
    expect(await db.rows("select 1 from public.startups", [], "anon")).toHaveLength(2);
    expect(await db.rows("select 1 from public.investments", [], "anon")).toHaveLength(1);
    expect(await db.errorOf("select 1 from public.investors", [], "anon")).toMatch(/permission denied/);
  });

  it.each([
    ["girişim ekleme", "insert into public.startups (name, pitch_order) values ('x', 9)"],
    ["girişim toplamını değiştirme", "update public.startups set total_raised = 999 where true"],
    ["girişim silme", "delete from public.startups where true"],
    ["sahne modunu değiştirme", "update public.event_config set stage_mode = 'PITCHING' where true"],
    ["yatırım ekleme", "insert into public.investments (investor_id, startup_id, investor_nickname, amount) select i.id, s.id, 'x', 1 from public.investors i, public.startups s limit 1"],
    ["yatırım silme", "delete from public.investments where true"],
  ])("tablo yazamaz: %s", async (_label, sql) => {
    expect(await db.errorOf(sql, [], "anon")).toMatch(/permission denied/);
  });

  it.each([
    ["register_or_get_investor", "select * from public.register_or_get_investor('v1:anon-attempt-fingerprint', 'x')"],
    ["execute_investment_for_device", `select * from public.execute_investment_for_device('${FP_A}', '${UNKNOWN_ID}', 1, null)`],
    ["execute_investment", `select * from public.execute_investment('${UNKNOWN_ID}', '${UNKNOWN_ID}', 1, null)`],
    ["reset_event_data", "select public.reset_event_data(true)"],
    ["reorder_startups", "select public.reorder_startups(array[]::uuid[])"],
    ["admin_set_investor_banned", `select * from public.admin_set_investor_banned('${UNKNOWN_ID}', true, true)`],
    ["admin_rename_investor", `select public.admin_rename_investor('${UNKNOWN_ID}', 'x')`],
  ])("yazma RPC'sini çağıramaz: %s", async (_name, sql) => {
    expect(await db.errorOf(sql, [], "anon")).toMatch(/permission denied for function/);
  });

  it("yalnızca sayı dönen herkese açık RPC'leri çağırabilir", async () => {
    const rate = await db.one<{ joins_last_minute: number; alert_threshold: number }>(
      "select * from public.get_join_rate()",
      [],
      "anon",
    );
    expect(Number(rate.joins_last_minute)).toBe(1);
    expect(rate.alert_threshold).toBe(60);

    const active = await db.one<{ n: number }>("select public.get_active_investors() as n", [], "anon");
    expect(Number(active.n)).toBe(1);
  });
});

describe("hata kaydı (migration 010)", () => {
  const LOG = "select public.log_error_event($1, $2, $3, $4, $5) as ok";
  const log = async (message: string, route = "/", source = "client", stack = "") =>
    (await db.one<{ ok: boolean }>(LOG, [source, route, message, stack, "abc1234"])).ok;
  const events = () =>
    db.rows<{ source: string; route: string; message: string; count: number; build: string }>(
      "select source, route, message, count, build from public.error_events order by first_seen, message",
    );
  /** Sınır testleri için doğrudan satır ekler (yönetici bağlantısıyla). */
  const fill = (n: number, age: string) =>
    db.rows(
      `insert into public.error_events (fingerprint, source, message, first_seen, last_seen)
       select md5('dolgu-' || g), 'client', 'dolgu ' || g, now() - $2::interval, now() - $2::interval
         from generate_series(1, $1::int) g`,
      [n, age],
    );

  it("yeni hata bir satır yazar; aynı hata yalnızca sayacı artırır", async () => {
    expect(await log("TypeError: x tanımsız", "/invest")).toBe(true);
    expect(await log("TypeError: x tanımsız", "/invest")).toBe(true);
    expect(await log("TypeError: x tanımsız", "/invest")).toBe(true);
    expect(await events()).toEqual([{ source: "client", route: "/invest", message: "TypeError: x tanımsız", count: 3, build: "abc1234" }]);
  });

  it("farklı mesaj, yol ya da kaynak ayrı satırdır", async () => {
    await log("Hata A", "/");
    await log("Hata B", "/");
    await log("Hata A", "/stage");
    await log("Hata A", "/", "server");
    expect(await events()).toHaveLength(4);
  });

  it("boş mesajı yazmaz; uzun metni sınırlar; bilinmeyen kaynağı tarayıcı sayar", async () => {
    expect(await log("   ")).toBe(false);
    expect(await log("m".repeat(900), "/" + "r".repeat(400), "baska", "s".repeat(5000))).toBe(true);
    const row = await db.one<{ source: string; m: number; r: number; s: number }>(
      "select source, char_length(message) as m, char_length(route) as r, char_length(stack) as s from public.error_events",
    );
    expect(row).toEqual({ source: "client", m: 300, r: 120, s: 1500 });
  });

  it("200 farklı hatadan sonra yenisini yazmaz, bilinen hatanın sayacı yine artar", async () => {
    await log("ilk hata");
    await fill(199, "2 hours");
    expect(await log("201. hata")).toBe(false);
    expect(await log("ilk hata")).toBe(true);
    const total = await db.one<{ n: number }>("select count(*)::int as n from public.error_events");
    expect(total.n).toBe(200);
  });

  it("bir dakikada 30 yeni hatadan sonrasını yazmaz", async () => {
    await fill(30, "5 seconds");
    expect(await log("fırtınanın devamı")).toBe(false);
    await db.rows("update public.error_events set first_seen = now() - interval '2 minutes' where true");
    expect(await log("fırtınadan sonra")).toBe(true);
  });

  it("14 gündür görülmeyen satırlar yeni yazımda silinir", async () => {
    await fill(3, "15 days");
    await log("taze hata");
    expect((await events()).map((e) => e.message)).toEqual(["taze hata"]);
  });

  it("temizleme tüm satırları siler ve sayısını döner", async () => {
    await log("Hata A");
    await log("Hata B");
    const cleared = await db.one<{ n: number }>("select public.clear_error_events() as n");
    expect(cleared.n).toBe(2);
    expect(await events()).toHaveLength(0);
  });

  it("tarayıcı anahtarı tabloyu okuyamaz, yazamaz ve RPC'leri çağıramaz", async () => {
    await log("gizli kalmalı");
    expect(await db.errorOf("select 1 from public.error_events", [], "anon")).toMatch(/permission denied/);
    expect(
      await db.errorOf("insert into public.error_events (fingerprint, source, message) values (md5('x'), 'client', 'x')", [], "anon"),
    ).toMatch(/permission denied/);
    expect(await db.errorOf("delete from public.error_events where true", [], "anon")).toMatch(/permission denied/);
    expect(await db.errorOf(LOG, ["client", "/", "x", "", ""], "anon")).toMatch(/permission denied for function/);
    expect(await db.errorOf("select public.clear_error_events()", [], "anon")).toMatch(/permission denied for function/);
    expect(await events()).toHaveLength(1);
  });
});

describe("admin girişi deneme sayacı (migration 011)", () => {
  const KEY_A = "a".repeat(64);
  const KEY_B = "b".repeat(64);
  const fail = async (key: string) => (await db.one<{ locked: boolean }>("select public.admin_login_failed($1) as locked", [key])).locked;
  const locked = async (key: string) => (await db.one<{ locked: boolean }>("select public.admin_login_locked($1) as locked", [key])).locked;
  const rowsOf = () => db.rows<{ key: string; count: number }>("select key, count from public.admin_login_attempts order by key");

  it("dört hatalı deneme kilitlemez, beşincisi kilitler", async () => {
    for (let i = 0; i < 4; i++) expect(await fail(KEY_A)).toBe(false);
    expect(await locked(KEY_A)).toBe(false);
    expect(await fail(KEY_A)).toBe(true);
    expect(await locked(KEY_A)).toBe(true);
    expect(await rowsOf()).toEqual([{ key: KEY_A, count: 5 }]);
  });

  it("sayaçlar anahtara özeldir", async () => {
    for (let i = 0; i < 5; i++) await fail(KEY_A);
    expect(await locked(KEY_B)).toBe(false);
    expect(await fail(KEY_B)).toBe(false);
  });

  it("on dakika dolunca kilit kalkar ve sayaç baştan başlar", async () => {
    for (let i = 0; i < 6; i++) await fail(KEY_A);
    await db.rows("update public.admin_login_attempts set window_start = now() - interval '11 minutes' where true");
    expect(await locked(KEY_A)).toBe(false);
    expect(await fail(KEY_A)).toBe(false);
    expect(await rowsOf()).toEqual([{ key: KEY_A, count: 1 }]);
  });

  it("başarılı giriş sayacı siler", async () => {
    for (let i = 0; i < 5; i++) await fail(KEY_A);
    await db.rows("select public.admin_login_clear($1)", [KEY_A]);
    expect(await locked(KEY_A)).toBe(false);
    expect(await rowsOf()).toHaveLength(0);
  });

  it("geçersiz anahtar sayılmaz; bir günden eski satırlar silinir", async () => {
    expect(await fail("kisa")).toBe(false);
    expect(await rowsOf()).toHaveLength(0);

    await fail(KEY_A);
    await db.rows("update public.admin_login_attempts set window_start = now() - interval '2 days' where true");
    await fail(KEY_B);
    expect((await rowsOf()).map((r) => r.key)).toEqual([KEY_B]);
  });

  it("tarayıcı anahtarı tabloya ve RPC'lere erişemez", async () => {
    await fail(KEY_A);
    expect(await db.errorOf("select 1 from public.admin_login_attempts", [], "anon")).toMatch(/permission denied/);
    expect(await db.errorOf("delete from public.admin_login_attempts where true", [], "anon")).toMatch(/permission denied/);
    for (const fn of ["admin_login_failed", "admin_login_locked", "admin_login_clear"]) {
      expect(await db.errorOf(`select public.${fn}($1)`, [KEY_A], "anon")).toMatch(/permission denied for function/);
    }
    expect(await rowsOf()).toEqual([{ key: KEY_A, count: 1 }]);
  });
});
