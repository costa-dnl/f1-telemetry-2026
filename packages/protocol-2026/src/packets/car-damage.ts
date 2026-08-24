import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type PlayerCarDamage } from "../types.js";
export const CAR_DAMAGE_PACKET_SIZE = 1133;
export const CAR_DAMAGE_RECORD_SIZE = 46;

export function parsePlayerCarDamage(buffer: Buffer, header: PacketHeader): PlayerCarDamage {
  if (buffer.length !== CAR_DAMAGE_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Car Damage packet must be ${CAR_DAMAGE_PACKET_SIZE} bytes, received ${buffer.length}`);
  const offset = HEADER_SIZE + header.playerCarIndex * CAR_DAMAGE_RECORD_SIZE;
  const floats = [0, 1, 2, 3].map((i) => buffer.readFloatLE(offset + i * 4)) as [number, number, number, number];
  const bytes = [0, 1, 2, 3].map((i) => buffer.readUInt8(offset + 16 + i)) as [number, number, number, number];
  return { tyreWear: floats, tyreDamage: bytes, frontLeftWingDamage: buffer.readUInt8(offset + 28), frontRightWingDamage: buffer.readUInt8(offset + 29),
    rearWingDamage: buffer.readUInt8(offset + 30), floorDamage: buffer.readUInt8(offset + 31), diffuserDamage: buffer.readUInt8(offset + 32),
    sidepodDamage: buffer.readUInt8(offset + 33), drsFault: buffer.readUInt8(offset + 34) === 1, ersFault: buffer.readUInt8(offset + 35) === 1,
    gearboxDamage: buffer.readUInt8(offset + 36), engineDamage: buffer.readUInt8(offset + 37) };
}
