import { describe, expect, it } from "vitest";
import type { PlayerLapData } from "@f1/protocol-2026";
import { DeltaCalculator } from "../src/telemetry/state/delta-calculator.js";

function lap(currentLap: number, distance: number, timeMs: number, lastLapTimeMs = 0, invalid = false): PlayerLapData {
  return { currentLap, lapDistanceM: distance, currentLapTimeMs: timeMs, lastLapTimeMs, currentLapInvalid: invalid,
    position: 1, sector1TimeMs: 25_000, sector2TimeMs: 28_000, sector: 0, totalDistanceM: distance };
}

describe("DeltaCalculator", () => {
  it("builds a reference after a valid lap and interpolates delta by distance", () => {
    const calculator = new DeltaCalculator();
    for (let i = 0; i <= 10; i++) expect(calculator.update(lap(1, i * 100, i * 8000))).toBeNull();
    calculator.update(lap(2, 0, 0, 80_000));
    expect(calculator.hasReference()).toBe(true);
    expect(calculator.update(lap(2, 500, 39_500))).toBe(-500);
  });

  it("does not use an invalid completed lap as reference", () => {
    const calculator = new DeltaCalculator();
    for (let i = 0; i <= 10; i++) calculator.update(lap(1, i * 100, i * 8000, 0, i === 5));
    calculator.update(lap(2, 0, 0, 80_000));
    expect(calculator.hasReference()).toBe(false);
  });
});
