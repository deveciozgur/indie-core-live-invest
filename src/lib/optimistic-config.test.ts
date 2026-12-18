import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/lib/action-result";
import type { EventConfig } from "@/types/database";
import { useEventStore } from "@/stores/event-store";
import { optimisticConfig } from "./optimistic-config";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const cfg = (stage_mode: EventConfig["stage_mode"], second: number) =>
  ({ id: 1, stage_mode, sound_enabled: true, updated_at: `2026-12-18T10:00:0${second}+00:00` }) as EventConfig;
const mode = () => useEventStore.getState().config?.stage_mode;

function deferred() {
  let resolve!: (r: ActionResult<EventConfig>) => void;
  const promise = new Promise<ActionResult<EventConfig>>((r) => (resolve = r));
  return { promise, resolve };
}

describe("optimisticConfig", () => {
  beforeEach(() => useEventStore.setState({ config: cfg("LOBBY_QR", 0), holdConfigUntil: 0 }));

  it("hemen uygular, başarısızsa geri alır", async () => {
    const d = deferred();
    const p = optimisticConfig({ stage_mode: "PITCHING" }, () => d.promise);
    expect(mode()).toBe("PITCHING");
    d.resolve({ ok: false, error: "UNKNOWN" });
    await p;
    expect(mode()).toBe("LOBBY_QR");
  });

  it("art arda iki değişiklikte ilk yanıt ekranı eski moda döndürmez", async () => {
    const a = deferred();
    const b = deferred();
    const p1 = optimisticConfig({ stage_mode: "PITCHING" }, () => a.promise);
    const p2 = optimisticConfig({ stage_mode: "VOTING_LOCKED" }, () => b.promise);
    a.resolve({ ok: true, data: cfg("PITCHING", 1) });
    await p1;
    expect(mode()).toBe("VOTING_LOCKED");
    b.resolve({ ok: true, data: cfg("VOTING_LOCKED", 2) });
    await p2;
    expect(mode()).toBe("VOTING_LOCKED");
  });

  it("ilk işlem başarısız olsa da ikincinin sonucu korunur", async () => {
    const a = deferred();
    const b = deferred();
    const p1 = optimisticConfig({ stage_mode: "PITCHING" }, () => a.promise);
    const p2 = optimisticConfig({ stage_mode: "VOTING_LOCKED" }, () => b.promise);
    a.resolve({ ok: false, error: "UNKNOWN" });
    await p1;
    b.resolve({ ok: true, data: cfg("VOTING_LOCKED", 2) });
    await p2;
    expect(mode()).toBe("VOTING_LOCKED");
  });
});
