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
});
