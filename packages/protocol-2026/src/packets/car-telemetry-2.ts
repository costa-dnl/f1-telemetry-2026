import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type PlayerCarTelemetry2 } from "../types.js";
export const CAR_TELEMETRY_2_PACKET_SIZE = 269;
export const CAR_TELEMETRY_2_RECORD_SIZE = 10;
export function parsePlayerCarTelemetry2(buffer: Buffer, header: PacketHeader): PlayerCarTelemetry2 {
  if (buffer.length !== CAR_TELEMETRY_2_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Car Telemetry 2 packet must be ${CAR_TELEMETRY_2_PACKET_SIZE} bytes, received ${buffer.length}`);
  const o = HEADER_SIZE + header.playerCarIndex * CAR_TELEMETRY_2_RECORD_SIZE;
  return { activeAeroMode: buffer.readUInt8(o), activeAeroAvailable: buffer.readUInt8(o + 1) === 1,
    activeAeroActivationDistanceM: buffer.readUInt16LE(o + 2), overtakeAvailable: buffer.readUInt8(o + 4) === 1,
    overtakeActive: buffer.readUInt8(o + 5) === 1, overtakeActivationDistanceM: buffer.readUInt16LE(o + 6),
    uses2026Regulations: buffer.readUInt8(o + 8) === 1, drivingWrongWay: buffer.readUInt8(o + 9) === 1 };
}
