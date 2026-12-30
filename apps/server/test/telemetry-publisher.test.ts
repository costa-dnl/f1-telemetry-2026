import { EventEmitter } from "node:events";
import type { WebSocket } from "ws";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RaceEngineer } from "../src/engineer/race-engineer.js";
import { TelemetryPublisher } from "../src/realtime/telemetry-publisher.js";
import type { TelemetrySnapshot, TelemetryStateStore } from "../src/telemetry/state/telemetry-state-store.js";

const snapshot = {
  type: "telemetrySnapshot", session: { uid: "session-1" }, connection: { status: "connected" }, car: { currentLap: 1 },
  race: { flag: 0, safetyCarStatus: 0 }, classification: [{ carIndex: 0, player: true }], drivers: [],
  proximity: { valid: true, left: "clear", right: "clear" },
  report: [{ id: 1, category: "penalty", title: "Punição", detail: "", involvedCars: [0] }]
} as unknown as TelemetrySnapshot;

describe("TelemetryPublisher", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("does not replay old reports as current when the first client connects", () => {
    const engineer = new RaceEngineer();
    const publisher = new TelemetryPublisher({ snapshot: () => snapshot } as unknown as TelemetryStateStore, 10, engineer);
    publisher.start();
    vi.advanceTimersByTime(60_000);
    const client = Object.assign(new EventEmitter(), { OPEN: 1, readyState: 1, send: vi.fn() });
    publisher.add(client as unknown as WebSocket);
    vi.advanceTimersByTime(200);
    expect(engineer.state(null).pending).toHaveLength(0);
    expect(engineer.state(null).messages[0]).toMatchObject({ title: "Punição", status: "expired" });
    publisher.stop();
  });
});
