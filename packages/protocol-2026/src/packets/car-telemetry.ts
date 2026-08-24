import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type PlayerCarTelemetry } from "../types.js";

export const CAR_TELEMETRY_PACKET_SIZE = 1448;
export const CAR_TELEMETRY_RECORD_SIZE = 59;

export function parsePlayerCarTelemetry(buffer: Buffer, header: PacketHeader): PlayerCarTelemetry {
  if (buffer.length !== CAR_TELEMETRY_PACKET_SIZE) {
    throw new PacketParseError("INVALID_SIZE", `Car Telemetry packet must be ${CAR_TELEMETRY_PACKET_SIZE} bytes, received ${buffer.length}`);
  }
  const offset = HEADER_SIZE + header.playerCarIndex * CAR_TELEMETRY_RECORD_SIZE;
  const fourUInt16 = (at: number) => [0, 1, 2, 3].map((index) => buffer.readUInt16LE(at + index * 2)) as [number, number, number, number];
  const fourUInt8 = (at: number) => [0, 1, 2, 3].map((index) => buffer.readUInt8(at + index)) as [number, number, number, number];
  const fourFloat = (at: number) => [0, 1, 2, 3].map((index) => buffer.readFloatLE(at + index * 4)) as [number, number, number, number];
  return {
    speed: buffer.readUInt16LE(offset),
    throttle: buffer.readFloatLE(offset + 2),
    steer: buffer.readFloatLE(offset + 6),
    brake: buffer.readFloatLE(offset + 10),
    clutch: buffer.readUInt8(offset + 14),
    gear: buffer.readInt8(offset + 15),
    engineRpm: buffer.readUInt16LE(offset + 16),
    drs: buffer.readUInt8(offset + 18) === 1,
    revLightsPercent: buffer.readUInt8(offset + 19),
    brakeTemperatures: fourUInt16(offset + 22),
    tyreSurfaceTemperatures: fourUInt8(offset + 30),
    tyreInnerTemperatures: fourUInt8(offset + 34),
    tyrePressures: fourFloat(offset + 39)
  };
}
