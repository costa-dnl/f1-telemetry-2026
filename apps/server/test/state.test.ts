import { describe, expect, it } from "vitest";
import type { ParsedPacket, PacketHeader } from "@f1/protocol-2026";
import { PacketId } from "@f1/protocol-2026";
import { TelemetryDiagnostics } from "../src/telemetry/diagnostics/telemetry-diagnostics.js";
import { ConnectionMonitor } from "../src/telemetry/state/connection-monitor.js";
import { TelemetryStateStore } from "../src/telemetry/state/telemetry-state-store.js";

function header(packetId: PacketId, frame: number, uid = 1n): PacketHeader {
  return { packetFormat: 2026, gameYear: 26, gameMajorVersion: 1, gameMinorVersion: 0, packetVersion: 1,
    packetId, sessionUid: uid, sessionTime: frame / 20, frameIdentifier: frame,
    overallFrameIdentifier: frame, playerCarIndex: 0, secondaryPlayerCarIndex: 255 };
}

describe("TelemetryStateStore", () => {
  it("aggregates packet domains and invalidates the view after timeout", () => {
    let now = 1000;
    const diagnostics = new TelemetryDiagnostics();
    const connection = new ConnectionMonitor(2000, () => now);
    const store = new TelemetryStateStore(connection, diagnostics, () => now);
    store.apply({ kind: "carTelemetry", header: header(PacketId.CarTelemetry, 10), player: {
      speed: 300, throttle: 1, steer: 0, brake: 0, clutch: 0, gear: 8, engineRpm: 11000, drs: false, revLightsPercent: 80,
      brakeTemperatures: [500, 500, 500, 500], tyreSurfaceTemperatures: [90, 90, 90, 90], tyreInnerTemperatures: [85, 85, 85, 85], tyrePressures: [23, 23, 21, 21]
    } });
    store.apply({ kind: "lapData", header: header(PacketId.LapData, 10), cars: [], player: {
      lastLapTimeMs: 82_000, currentLapTimeMs: 5_000, position: 2, currentLap: 8, sector1TimeMs: 0, sector2TimeMs: 0,
      sector: 0, currentLapInvalid: false, lapDistanceM: 300, totalDistanceM: 40_000
    } });
    expect(store.snapshot().car).toMatchObject({ speed: 300, position: 2, currentLap: 8 });
    now = 3001;
    expect(store.snapshot()).toMatchObject({ connection: { status: "interrupted" }, car: { speed: null, position: null } });
  });

  it("rejects duplicate or older frames and resets on a new session", () => {
    const diagnostics = new TelemetryDiagnostics();
    const store = new TelemetryStateStore(new ConnectionMonitor(2000), diagnostics);
    const packet = (frame: number, uid = 1n, speed = frame): ParsedPacket => ({ kind: "carTelemetry", header: header(PacketId.CarTelemetry, frame, uid), player: {
      speed, throttle: 0, steer: 0, brake: 0, clutch: 0, gear: 1, engineRpm: 5000, drs: false, revLightsPercent: 0,
      brakeTemperatures: [0, 0, 0, 0], tyreSurfaceTemperatures: [0, 0, 0, 0], tyreInnerTemperatures: [0, 0, 0, 0], tyrePressures: [0, 0, 0, 0]
    } });
    expect(store.apply(packet(10))).toBe(true);
    expect(store.apply(packet(9))).toBe(false);
    expect(diagnostics.metrics.outOfOrder).toBe(1);
    store.apply(packet(1, 2n, 99));
    expect(store.snapshot()).toMatchObject({ session: { uid: "2" }, car: { speed: 99, position: null } });
  });
});
