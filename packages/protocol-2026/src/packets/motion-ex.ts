import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader } from "../types.js";

export const MOTION_EX_PACKET_SIZE = 273;

export function parseMotionEx(buffer: Buffer, header: PacketHeader) {
  if (buffer.length !== MOTION_EX_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Motion Ex packet must be ${MOTION_EX_PACKET_SIZE} bytes, received ${buffer.length}`);
  const four = (floatIndex: number) => [0, 1, 2, 3].map((index) => buffer.readFloatLE(HEADER_SIZE + (floatIndex + index) * 4)) as [number, number, number, number];
  const one = (floatIndex: number) => buffer.readFloatLE(HEADER_SIZE + floatIndex * 4);
  return { kind: "motionEx" as const, header, motionEx: {
    suspensionPosition: four(0), suspensionVelocity: four(4), suspensionAcceleration: four(8), wheelSpeed: four(12),
    wheelSlipRatio: four(16), wheelSlipAngle: four(20), wheelLateralForce: four(24), wheelLongitudinalForce: four(28),
    centreOfGravityHeightM: one(32), localVelocity: [one(33), one(34), one(35)] as [number, number, number],
    angularVelocity: [one(36), one(37), one(38)] as [number, number, number], angularAcceleration: [one(39), one(40), one(41)] as [number, number, number],
    frontWheelsAngleRad: one(42), wheelVerticalForce: four(43), frontAeroHeightM: one(47), rearAeroHeightM: one(48),
    frontRollAngleRad: one(49), rearRollAngleRad: one(50), chassisYawRad: one(51), chassisPitchRad: one(52), wheelCamberRad: four(53), wheelCamberGainRad: four(57)
  } };
}
