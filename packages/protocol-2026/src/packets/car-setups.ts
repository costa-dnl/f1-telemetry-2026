import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, MAX_CARS, type CarSetup, type PacketHeader } from "../types.js";

export const CAR_SETUPS_RECORD_SIZE = 50;
export const CAR_SETUPS_PACKET_SIZE = HEADER_SIZE + MAX_CARS * CAR_SETUPS_RECORD_SIZE + 4;

function parseCarSetupRecord(buffer: Buffer, carIndex: number): CarSetup {
  const offset = HEADER_SIZE + carIndex * CAR_SETUPS_RECORD_SIZE;
  return {
    carIndex,
    frontWing: buffer.readUInt8(offset), rearWing: buffer.readUInt8(offset + 1),
    onThrottleDifferentialPercent: buffer.readUInt8(offset + 2), offThrottleDifferentialPercent: buffer.readUInt8(offset + 3),
    frontCamber: buffer.readFloatLE(offset + 4), rearCamber: buffer.readFloatLE(offset + 8),
    frontToe: buffer.readFloatLE(offset + 12), rearToe: buffer.readFloatLE(offset + 16),
    frontSuspension: buffer.readUInt8(offset + 20), rearSuspension: buffer.readUInt8(offset + 21),
    frontAntiRollBar: buffer.readUInt8(offset + 22), rearAntiRollBar: buffer.readUInt8(offset + 23),
    frontRideHeight: buffer.readUInt8(offset + 24), rearRideHeight: buffer.readUInt8(offset + 25),
    brakePressurePercent: buffer.readUInt8(offset + 26), brakeBiasPercent: buffer.readUInt8(offset + 27), engineBrakingPercent: buffer.readUInt8(offset + 28),
    tyrePressuresPsi: [buffer.readFloatLE(offset + 29), buffer.readFloatLE(offset + 33), buffer.readFloatLE(offset + 37), buffer.readFloatLE(offset + 41)],
    ballast: buffer.readUInt8(offset + 45), fuelLoadKg: buffer.readFloatLE(offset + 46)
  };
}

export function parseCarSetups(buffer: Buffer, header: PacketHeader) {
  if (buffer.length !== CAR_SETUPS_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Car Setups packet must be ${CAR_SETUPS_PACKET_SIZE} bytes, received ${buffer.length}`);
  const cars = Array.from({ length: MAX_CARS }, (_, carIndex) => parseCarSetupRecord(buffer, carIndex));
  return { kind: "carSetups" as const, header, player: cars[header.playerCarIndex], cars, nextFrontWingValue: buffer.readFloatLE(HEADER_SIZE + MAX_CARS * CAR_SETUPS_RECORD_SIZE) };
}
