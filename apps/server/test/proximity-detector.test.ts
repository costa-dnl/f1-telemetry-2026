import { describe, expect, it } from "vitest";
import type { CarMotionPosition } from "@f1/protocol-2026";
import { ProximityDetector } from "../src/telemetry/state/proximity-detector.js";

const car = (carIndex: number, x: number, z: number, velocityX = 0, velocityZ = 20): CarMotionPosition => ({ carIndex, x, z, velocityX, velocityZ });

describe("ProximityDetector", () => {
  it("confirms cars on both sides and releases them with hysteresis", () => {
    const detector = new ProximityDetector();
    const player = car(0, 0, 0);
    expect(detector.update([player, car(1, 3, 0), car(2, -3, 0)], 0, 0)).toMatchObject({ left: "entering", right: "entering" });
    const alongside = detector.update([player, car(1, 3, 0), car(2, -3, 0)], 0, 120);
    expect(alongside).toMatchObject({ left: "alongside", right: "alongside", valid: true });
    expect(alongside.contacts).toEqual(expect.arrayContaining([expect.objectContaining({ carIndex: 1, lateralM: -3 }), expect.objectContaining({ carIndex: 2, lateralM: 3 })]));
    expect(detector.update([player, car(1, 5.5, 0), car(2, -5.5, 0)], 0, 150)).toMatchObject({ left: "leaving", right: "leaving" });
    expect(detector.update([player, car(1, 12, 0), car(2, -12, 0)], 0, 450)).toMatchObject({ left: "clear", right: "clear" });
  });

  it("detects rapid approach from behind and expires stale motion", () => {
    const detector = new ProximityDetector();
    const result = detector.update([car(0, 0, 0), car(1, 0.5, -20, 0, 35)], 0, 1000);
    expect(result.rapidApproach).toMatchObject({ direction: "behind", side: "center", closingSpeedMps: 15 });
    expect(detector.snapshot(1501)).toMatchObject({ valid: false, rapidApproach: null, contacts: [] });
  });
});
