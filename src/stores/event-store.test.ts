import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventConfig, Startup } from "@/types/database";
import { phoneDataVersion, useEventStore } from "./event-store";

const get = () => useEventStore.getState();

const cfg = (over: Partial<EventConfig> = {}): EventConfig =>
  ({
    id: 1,
    stage_mode: "LOBBY_QR",
    active_startup_id: null,
    investment_scope: "ACTIVE_ONLY",
    initial_budget: 1_000_000,
    sound_enabled: true,
    ticker_message: null,
    registration_open: true,
    join_alert_per_min: 60,
    data_version: 1,
    list_version: 1,
    admin_sessions_valid_after: "1970-01-01T00:00:00Z",
    updated_at: "2026-12-11T10:00:00.000Z",
    ...over,
  }) as EventConfig;

const st = (id: string, pitch_order: number): Startup => ({ id, pitch_order, name: id, total_raised: 0 }) as Startup;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
  useEventStore.setState({ config: null, startups: [], startupsLoaded: false, holdConfigUntil: 0, holdStartupsUntil: 0 });
});
afterEach(() => vi.useRealTimers());

describe("event-store config", () => {
  it("sıra dışı gelen eski config'i yok sayar", () => {
    get().setConfig(cfg({ stage_mode: "PITCHING", updated_at: "2026-12-11T10:00:05.000Z" }));
    get().setConfig(cfg({ stage_mode: "LOBBY_QR", updated_at: "2026-12-11T10:00:01.000Z" }), { fromServer: true });
    expect(get().config?.stage_mode).toBe("PITCHING");
  });

  it("iyimser yama tutma süresinde sunucu verisini yok sayar, geri alma eski hale döner", () => {
    get().setConfig(cfg());
    const rollback = get().patchConfigOptimistic({ stage_mode: "PITCHING" });
    get().setConfig(cfg({ updated_at: "2026-12-11T10:00:01.000Z" }), { fromServer: true });
    expect(get().config?.stage_mode).toBe("PITCHING");
    rollback();
    expect(get().config?.stage_mode).toBe("LOBBY_QR");
  });

  it("tutma süresi dolunca sunucu verisi uygulanır", () => {
    get().setConfig(cfg());
    get().patchConfigOptimistic({ stage_mode: "PITCHING" });
    vi.advanceTimersByTime(2000);
    get().setConfig(cfg({ stage_mode: "VOTING_LOCKED", updated_at: "2026-12-11T10:00:02.000Z" }), { fromServer: true });
    expect(get().config?.stage_mode).toBe("VOTING_LOCKED");
  });
});

describe("event-store girişim sırası", () => {
  it("iyimser sıralama uygular ve geri alınabilir", () => {
    get().setStartups([st("a", 1), st("b", 2), st("c", 3)]);
    const rollback = get().reorderOptimistic(["c", "a", "b"]);
    expect(get().startups.map((s) => s.id)).toEqual(["c", "a", "b"]);
    // Tutma süresinde gelen eski sunucu listesi ezmez
    get().setStartups([st("a", 1), st("b", 2), st("c", 3)], { fromServer: true });
    expect(get().startups.map((s) => s.id)).toEqual(["c", "a", "b"]);
    rollback();
    expect(get().startups.map((s) => s.id)).toEqual(["a", "b", "c"]);
  });
});

describe("phoneDataVersion", () => {
  it("list_version'ı kullanır; 007 öncesinde data_version'a düşer", () => {
    expect(phoneDataVersion(cfg({ data_version: 9, list_version: 3 }))).toBe(3);
    const old = cfg({ data_version: 9 }) as Partial<EventConfig>;
    delete old.list_version;
    expect(phoneDataVersion(old as EventConfig)).toBe(9);
  });
});
