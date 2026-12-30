import { describe, expect, it } from "vitest";
import { RaceStrategyCalculator } from "../src/telemetry/state/race-strategy-calculator.js";

describe("RaceStrategyCalculator", () => {
  it("calculates rolling fuel and tyre projections after completed laps", () => {
    const calculator = new RaceStrategyCalculator();
    calculator.updateStatus(20, 1); calculator.updateWear([10, 10, 10, 10]); calculator.updateLap({ currentLap: 2 });
    calculator.updateStatus(18, 2); calculator.updateWear([12, 12, 12, 12]); calculator.updateLap({ currentLap: 3 });
    calculator.updateStatus(16, 3); calculator.updateWear([14, 14, 14, 14]); calculator.updateLap({ currentLap: 4 });
    expect(calculator.snapshot(12, 4, 0)).toMatchObject({ fuelConsumptionKgPerLap: 2, fuelAutonomyLaps: 8,
      tyreWearPercentPerLap: 2, tyreLifeRemainingLaps: 33, confidence: "medium", sampleCount: 2,
      recommendation: "Economize combustível" });
  });

  it("resets samples after a flashback and prioritizes rain", () => {
    const calculator = new RaceStrategyCalculator();
    calculator.updateStatus(10, 1); calculator.updateWear([20, 20, 20, 20]); calculator.updateLap({ currentLap: 3 });
    calculator.updateStatus(8, 2); calculator.updateWear([22, 22, 22, 22]); calculator.updateLap({ currentLap: 4 });
    calculator.updateLap({ currentLap: 2 });
    expect(calculator.snapshot(10, 2, 70)).toMatchObject({ fuelConsumptionKgPerLap: null, sampleCount: 0,
      recommendation: "Prepare uma troca para pneus de chuva", confidence: "low" });
  });

  it.each([["tyre age", 0], ["wear only", 9]])("discards the previous tyre set after a pit stop detected by %s", (_signal, newAge) => {
    const calculator = new RaceStrategyCalculator();
    calculator.updateStatus(50, 5); calculator.updateWear([30, 30, 30, 30]); calculator.updateLap({ currentLap: 6 });
    calculator.updateStatus(48, 6); calculator.updateWear([40, 40, 40, 40]); calculator.updateLap({ currentLap: 7 });
    expect(calculator.snapshot(30, 7, 0).tyreWearPercentPerLap).toBe(10);
    calculator.updateStatus(47, newAge); calculator.updateWear([1, 1, 1, 1]);
    expect(calculator.snapshot(30, 7, 0)).toMatchObject({ tyreWearPercentPerLap: null, tyreLifeRemainingLaps: null, pitWindow: null, fuelConsumptionKgPerLap: 2 });
    calculator.updateStatus(46, newAge + 1); calculator.updateWear([2, 2, 2, 2]); calculator.updateLap({ currentLap: 8 });
    expect(calculator.snapshot(30, 8, 0).tyreWearPercentPerLap).toBeNull();
    calculator.updateStatus(44, newAge + 2); calculator.updateWear([4, 4, 4, 4]); calculator.updateLap({ currentLap: 9 });
    expect(calculator.snapshot(30, 9, 0).tyreWearPercentPerLap).toBe(2);
  });
});
