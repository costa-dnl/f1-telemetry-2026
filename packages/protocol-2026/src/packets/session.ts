import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type SessionData } from "../types.js";
export const SESSION_PACKET_SIZE = 926;
export function parseSession(buffer: Buffer, _header: PacketHeader): SessionData {
  if (buffer.length !== SESSION_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Session packet must be ${SESSION_PACKET_SIZE} bytes, received ${buffer.length}`);
  const o = HEADER_SIZE;
  const count = Math.min(buffer.readUInt8(o + 126), 64);
  const forecast = Array.from({ length: count }, (_, index) => {
    const sample = o + 127 + index * 8;
    return { timeOffsetMinutes: buffer.readUInt8(sample + 1), weather: buffer.readUInt8(sample + 2), rainPercentage: buffer.readUInt8(sample + 7) };
  });
  return { weather: buffer.readUInt8(o), trackTemperatureC: buffer.readInt8(o + 1), airTemperatureC: buffer.readInt8(o + 2),
    totalLaps: buffer.readUInt8(o + 3), trackLengthM: buffer.readUInt16LE(o + 4), sessionType: buffer.readUInt8(o + 6),
    trackId: buffer.readInt8(o + 7), sessionTimeLeftS: buffer.readUInt16LE(o + 9), pitSpeedLimitKph: buffer.readUInt8(o + 13),
    safetyCarStatus: buffer.readUInt8(o + 124), forecast };
}
