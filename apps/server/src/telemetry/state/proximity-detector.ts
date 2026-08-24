import type { CarMotionPosition } from "@f1/protocol-2026";

export type ProximitySideState = "clear" | "entering" | "alongside" | "leaving";
export interface ProximitySnapshot {
  valid: boolean;
  left: ProximitySideState;
  right: ProximitySideState;
  rapidApproach: { side: "left" | "right" | "center"; direction: "ahead" | "behind"; distanceM: number; closingSpeedMps: number } | null;
  updatedAt: number | null;
}

interface SideMemory { state: ProximitySideState; candidateSince: number | null; leavingSince: number | null }

export class ProximityDetector {
  private left: SideMemory = this.emptySide();
  private right: SideMemory = this.emptySide();
  private rapidApproach: ProximitySnapshot["rapidApproach"] = null;
  private updatedAt: number | null = null;

  update(cars: CarMotionPosition[], playerIndex: number, at: number): ProximitySnapshot {
    const player = cars.find((car) => car.carIndex === playerIndex);
    if (!player) return this.snapshot(at);
    const speed = Math.hypot(player.velocityX, player.velocityZ);
    if (speed < 2) { this.reset(); return this.snapshot(at); }
    const forwardX = player.velocityX / speed, forwardZ = player.velocityZ / speed;
    const rightX = -forwardZ, rightZ = forwardX;
    let leftAlongside = false, rightAlongside = false;
    let leftExit = false, rightExit = false;
    let quickest: ProximitySnapshot["rapidApproach"] = null;

    for (const rival of cars) {
      if (rival.carIndex === playerIndex || (rival.x === 0 && rival.z === 0 && rival.velocityX === 0 && rival.velocityZ === 0)) continue;
      const dx = rival.x - player.x, dz = rival.z - player.z;
      const longitudinal = dx * forwardX + dz * forwardZ;
      const lateral = dx * rightX + dz * rightZ;
      const absLateral = Math.abs(lateral);
      const isLeft = lateral < 0;
      if (absLateral >= 0.7 && absLateral <= 4.8 && Math.abs(longitudinal) <= 7) isLeft ? leftAlongside = true : rightAlongside = true;
      if (absLateral <= 6.2 && Math.abs(longitudinal) <= 10) isLeft ? leftExit = true : rightExit = true;

      const relativeVx = rival.velocityX - player.velocityX, relativeVz = rival.velocityZ - player.velocityZ;
      const relativeForwardSpeed = relativeVx * forwardX + relativeVz * forwardZ;
      const closingSpeed = longitudinal >= 0 ? -relativeForwardSpeed : relativeForwardSpeed;
      const distance = Math.hypot(dx, dz);
      if (distance >= 8 && distance <= 45 && absLateral <= 6 && closingSpeed >= 10) {
        const timeToContact = distance / closingSpeed;
        if (!quickest || timeToContact < quickest.distanceM / quickest.closingSpeedMps) quickest = {
          side: absLateral < 1.4 ? "center" : isLeft ? "left" : "right", direction: longitudinal >= 0 ? "ahead" : "behind",
          distanceM: Math.round(distance * 10) / 10, closingSpeedMps: Math.round(closingSpeed * 10) / 10
        };
      }
    }
    this.left = this.advance(this.left, leftAlongside, leftExit, at);
    this.right = this.advance(this.right, rightAlongside, rightExit, at);
    this.rapidApproach = quickest; this.updatedAt = at;
    return this.snapshot(at);
  }

  snapshot(at: number): ProximitySnapshot {
    if (this.updatedAt === null || at - this.updatedAt > 500) return { valid: false, left: "clear", right: "clear", rapidApproach: null, updatedAt: this.updatedAt };
    return { valid: true, left: this.left.state, right: this.right.state, rapidApproach: this.rapidApproach, updatedAt: this.updatedAt };
  }

  reset() { this.left = this.emptySide(); this.right = this.emptySide(); this.rapidApproach = null; this.updatedAt = null; }

  private advance(memory: SideMemory, detected: boolean, withinExitBounds: boolean, at: number): SideMemory {
    if (detected) {
      const candidateSince = memory.candidateSince ?? at;
      return { state: at - candidateSince >= 100 ? "alongside" : "entering", candidateSince, leavingSince: null };
    }
    if ((memory.state === "alongside" || memory.state === "entering") && withinExitBounds) return { state: "leaving", candidateSince: null, leavingSince: memory.leavingSince ?? at };
    if (memory.state === "leaving" && withinExitBounds && at - (memory.leavingSince ?? at) < 250) return memory;
    return this.emptySide();
  }

  private emptySide(): SideMemory { return { state: "clear", candidateSince: null, leavingSince: null }; }
}
