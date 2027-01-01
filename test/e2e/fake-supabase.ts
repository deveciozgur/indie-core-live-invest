import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import type { PGlite } from "@electric-sql/pglite";
import { openMigratedDb } from "../db/pglite";
import { ANON_KEY, FAKE_SUPABASE_PORT, SERVICE_KEY } from "./env";

/**
 * Uçtan uca testler için sahte Supabase: bellek içi Postgres (PGlite, tüm migration'lar yüklü)
 * önünde, uygulamanın kullandığı kadar PostgREST konuşan küçük bir HTTP sunucusu.
 * Canlı Supabase'e BAĞLANMAZ; yalnızca 127.0.0.1'i dinler.
 *
 * Desteklenenler (uygulamanın sorguları): GET/HEAD/POST/PATCH/DELETE /rest/v1/<tablo>
 * (select, eq/neq/gt/gte/lt/lte/ilike/in/is süzgeçleri, order, limit, offset, count=exact,
 * tek nesne yanıtı) ve POST /rest/v1/rpc/<fonksiyon>. `apikey` başlığı rolü belirler
 * (anon / service_role), yani RLS ve yetkiler gerçekten uygulanır. Realtime yoktur:
 * sahne ve admin yoklama yedeğiyle çalışır.
 *
 * Test yardımcıları: POST /__e2e/reset (temiz durum + girişimler), POST /__e2e/sql.
 * Elle deneme için aynı sunucuyu `npm run dev:fake` da kullanır (scripts/dev-fake.ts).
 */

const TABLES = new Set(["startups", "event_config", "investors", "investments", "error_events"]);
const IDENT = /^[a-z_][a-z0-9_]*$/;
const OPS: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", ilike: "ilike" };

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "content-range",
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(String(body.message ?? status));
  }
}

const ident = (name: string) => {
  if (!IDENT.test(name)) throw new HttpError(400, { code: "PGRST100", message: `Geçersiz ad: ${name}` });
  return `"${name}"`;
};

/** PGlite bigint'i BigInt, zamanı Date döndürebilir → JSON'a uygun hale getir. */
const toJson = (value: unknown) =>
  JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? Number(v) : v));

/** Parametreler metin olarak gider; Postgres tipi kolondan çıkarır (dizi → `{a,b}`). */
const param = (v: unknown): unknown => {
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean") return v;
  if (Array.isArray(v)) return `{${v.map((x) => `"${String(x).replace(/(["\\])/g, "\\$1")}"`).join(",")}}`;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};

function selectList(raw: string | null): string {
  if (!raw || raw.trim() === "*") return "*";
  return raw
    .split(",")
    .map((c) => ident(c.trim()))
    .join(", ");
}

function whereClause(query: URLSearchParams, params: unknown[]): string {
  const parts: string[] = [];
  for (const [key, value] of query) {
    if (["select", "order", "limit", "offset", "columns"].includes(key)) continue;
    const dot = value.indexOf(".");
    const op = dot === -1 ? value : value.slice(0, dot);
    const arg = dot === -1 ? "" : value.slice(dot + 1);
    const col = ident(key);
    if (op === "is" && arg === "null") parts.push(`${col} is null`);
    else if (op === "in") {
      const items = arg
        .replace(/^\(|\)$/g, "")
        .split(",")
        .map((s) => s.trim().replace(/^"|"$/g, ""))
        .filter(Boolean);
      params.push(param(items));
      parts.push(`${col}::text = any($${params.length}::text[])`);
    } else if (OPS[op]) {
      params.push(op === "ilike" ? arg.replaceAll("*", "%") : arg);
      parts.push(`${col} ${OPS[op]} $${params.length}`);
    } else throw new HttpError(400, { code: "PGRST100", message: `Desteklenmeyen süzgeç: ${key}=${value}` });
  }
  return parts.length ? ` where ${parts.join(" and ")}` : "";
}

function orderClause(raw: string | null): string {
  if (!raw) return "";
  const parts = raw.split(",").map((item) => {
    const [col, dir] = item.split(".");
    return `${ident(col!)} ${dir === "desc" ? "desc" : "asc"}`;
  });
  return ` order by ${parts.join(", ")}`;
}

const intParam = (v: string | null) => (v !== null && /^\d+$/.test(v) ? Number(v) : null);

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : undefined;
}

function pgError(e: unknown): HttpError {
  const err = e as { code?: string; message?: string };
  const code = err.code ?? "XX000";
  const status = code === "42501" ? 403 : code === "23505" ? 409 : 400;
  return new HttpError(status, { code, message: err.message ?? "hata", details: null, hint: null });
}

/** Sahte Supabase'i başlatır; dinlemeye başlayınca çözülür. */
export async function startFakeSupabase(port: number = FAKE_SUPABASE_PORT): Promise<void> {
  const pg: PGlite = await openMigratedDb();

  // Tek bağlantı: `set role` + sorgu + `reset role` başka bir istekle karışmasın
  let queue: Promise<unknown> = Promise.resolve();
  const run = <T>(role: string | null, fn: () => Promise<T>): Promise<T> => {
    const next = queue.then(async () => {
      if (role) await pg.exec(`set role ${role}`);
      try {
        return await fn();
      } catch (e) {
        throw e instanceof HttpError ? e : pgError(e);
      } finally {
        if (role) await pg.exec("reset role");
      }
    });
    queue = next.catch(() => {});
    return next;
  };

  const roleOf = (req: IncomingMessage) => {
    const key = req.headers.apikey;
    if (key === SERVICE_KEY) return "service_role";
    if (key === ANON_KEY) return "anon";
    throw new HttpError(401, { code: "PGRST301", message: "Geçersiz API anahtarı" });
  };

  async function handleTable(req: IncomingMessage, table: string, query: URLSearchParams) {
    if (!TABLES.has(table)) throw new HttpError(404, { code: "PGRST205", message: `Tablo yok: ${table}` });
    const role = roleOf(req);
    const method = req.method ?? "GET";
    const prefer = String(req.headers.prefer ?? "");
    const wantsRows = method === "GET" || prefer.includes("return=representation");
    const cols = selectList(query.get("select"));
    const params: unknown[] = [];
    const target = `public.${ident(table)}`;
    let sql: string;
    let total: number | null = null;

    if (method === "GET" || method === "HEAD") {
      const where = whereClause(query, params);
      if (prefer.includes("count=exact")) {
        const c = await run(role, () => pg.query<{ n: number }>(`select count(*)::int as n from ${target}${where}`, params));
        total = c.rows[0]!.n;
      }
      const limit = intParam(query.get("limit"));
      const offset = intParam(query.get("offset"));
      sql = `select ${cols} from ${target}${where}${orderClause(query.get("order"))}`;
      if (limit !== null) sql += ` limit ${limit}`;
      if (offset !== null) sql += ` offset ${offset}`;
    } else if (method === "POST") {
      const body = await readBody(req);
      const rows = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[];
      const keys = Object.keys(rows[0] ?? {});
      const tuples = rows.map((r) => `(${keys.map((k) => (params.push(param(r[k])), `$${params.length}`)).join(", ")})`);
      sql = `insert into ${target} (${keys.map(ident).join(", ")}) values ${tuples.join(", ")} returning ${cols}`;
    } else if (method === "PATCH") {
      const body = (await readBody(req)) as Record<string, unknown>;
      const sets = Object.keys(body).map((k) => (params.push(param(body[k])), `${ident(k)} = $${params.length}`));
      sql = `update ${target} set ${sets.join(", ")}${whereClause(query, params)} returning ${cols}`;
    } else if (method === "DELETE") {
      sql = `delete from ${target}${whereClause(query, params)} returning ${cols}`;
    } else throw new HttpError(405, { code: "PGRST117", message: "Desteklenmeyen yöntem" });

    const result = method === "HEAD" ? { rows: [] as unknown[] } : await run(role, () => pg.query(sql, params));
    const headers: Record<string, string> = {};
    if (total !== null) headers["content-range"] = `${result.rows.length ? `0-${result.rows.length - 1}` : "*"}/${total}`;
    if (!wantsRows) return { status: method === "POST" ? 201 : 204, headers, body: undefined };

    if (String(req.headers.accept ?? "").includes("vnd.pgrst.object")) {
      if (result.rows.length !== 1) {
        throw new HttpError(406, {
          code: "PGRST116",
          message: "JSON object requested, multiple (or no) rows returned",
          details: `The result contains ${result.rows.length} rows`,
          hint: null,
        });
      }
      return { status: 200, headers, body: result.rows[0] };
    }
    return { status: method === "POST" ? 201 : 200, headers, body: result.rows };
  }

  async function handleRpc(req: IncomingMessage, fn: string) {
    const role = roleOf(req);
    const name = ident(fn);
    const args = ((await readBody(req)) ?? {}) as Record<string, unknown>;
    const meta = await run(null, () =>
      pg.query<{ proretset: boolean; rettype: string }>(
        "select p.proretset, p.prorettype::regtype::text as rettype from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1",
        [fn],
      ),
    );
    const info = meta.rows[0];
    if (!info) throw new HttpError(404, { code: "PGRST202", message: `Fonksiyon yok: ${fn}` });

    const params: unknown[] = [];
    const call = `public.${name}(${Object.keys(args)
      .map((k) => (params.push(param(args[k])), `${ident(k)} => $${params.length}`))
      .join(", ")})`;
    if (info.proretset) {
      const r = await run(role, () => pg.query(`select * from ${call}`, params));
      return { status: 200, headers: {}, body: r.rows };
    }
    const r = await run(role, () => pg.query<{ v: unknown }>(`select ${call} as v`, params));
    if (info.rettype === "void") return { status: 204, headers: {}, body: undefined };
    return { status: 200, headers: {}, body: r.rows[0]?.v ?? null };
  }

  /** Temiz durum: yatırımcı/yatırım yok, ayarlar varsayılan, gövdedeki girişimler eklenir. */
  async function handleReset(req: IncomingMessage) {
    const body = ((await readBody(req)) ?? {}) as { startups?: { name: string; tagline?: string; founders?: string }[] };
    await run(null, async () => {
      await pg.query("select public.reset_event_data(true)");
      await pg.exec("delete from public.startups where true");
      await pg.exec("delete from public.error_events where true");
      await pg.exec("delete from public.admin_login_attempts where true");
      await pg.exec(
        `update public.event_config set investment_scope = 'ALL_STARTUPS', initial_budget = 1000000, sound_enabled = true,
           ticker_message = null, join_alert_per_min = 60, admin_sessions_valid_after = 'epoch' where id = 1`,
      );
      let order = 0;
      for (const s of body.startups ?? []) {
        order += 1;
        await pg.query("insert into public.startups (name, tagline, founders, pitch_order) values ($1, $2, $3, $4)", [
          s.name,
          s.tagline ?? "",
          s.founders ?? null,
          order,
        ]);
      }
    });
    return { status: 200, headers: {}, body: { ok: true } };
  }

  async function handleSql(req: IncomingMessage) {
    const body = (await readBody(req)) as { sql: string; params?: unknown[] };
    const r = await run(null, () => pg.query(body.sql, body.params ?? []));
    return { status: 200, headers: {}, body: r.rows };
  }

  const send = (res: ServerResponse, status: number, headers: Record<string, string>, body: unknown) => {
    const text = body === undefined ? "" : toJson(body);
    res.writeHead(status, { ...CORS, ...headers, ...(text ? { "content-type": "application/json; charset=utf-8" } : {}) });
    res.end(text);
  };

  const server = createServer((req, res) => {
    void (async () => {
      try {
        if (req.method === "OPTIONS") return send(res, 204, {}, undefined);
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const path = url.pathname;
        let out: { status: number; headers: Record<string, string>; body: unknown };
        if (path === "/__e2e/health") out = { status: 200, headers: {}, body: { ok: true } };
        else if (path === "/__e2e/reset" && req.method === "POST") out = await handleReset(req);
        else if (path === "/__e2e/sql" && req.method === "POST") out = await handleSql(req);
        else if (path.startsWith("/rest/v1/rpc/")) out = await handleRpc(req, path.slice("/rest/v1/rpc/".length));
        else if (path.startsWith("/rest/v1/")) out = await handleTable(req, path.slice("/rest/v1/".length), url.searchParams);
        else throw new HttpError(404, { code: "E2E404", message: `Sahte Supabase bu yolu bilmiyor: ${path}` });
        send(res, out.status, out.headers, out.body);
      } catch (e) {
        const err = e instanceof HttpError ? e : new HttpError(500, { code: "E2E500", message: e instanceof Error ? e.message : String(e) });
        send(res, err.status, {}, err.body);
      }
    })();
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      console.log(`sahte Supabase hazır: http://127.0.0.1:${port}`);
      resolve();
    });
  });
}

// Doğrudan çalıştırıldığında (Playwright: `tsx test/e2e/fake-supabase.ts`) varsayılan portta başlar
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void startFakeSupabase();
}
