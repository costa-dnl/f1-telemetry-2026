import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, MAX_CARS, type CarMotionPosition, type PacketHeader } from "../types.js";
export const MOTION_PACKET_SIZE = 1325;
export const MOTION_RECORD_SIZE = 54;
export function parseMotion(buffer: Buffer, _header: PacketHeader): CarMotionPosition[] {
  if (buffer.length !== MOTION_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Motion packet must be ${MOTION_PACKET_SIZE} bytes, received ${buffer.length}`);
  return Array.from({ length: MAX_CARS }, (_, carIndex) => {
    const o = HEADER_SIZE + carIndex * MOTION_RECORD_SIZE;
    return { carIndex, x: buffer.readFloatLE(o), z: buffer.readFloatLE(o + 8), velocityX: buffer.readFloatLE(o + 12), velocityZ: buffer.readFloatLE(o + 20) };
  });
}
