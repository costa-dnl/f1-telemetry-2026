import { PacketParseError } from "../errors.js";
import { HEADER_SIZE, type PacketHeader, type TyreSetsData } from "../types.js";
export const TYRE_SETS_PACKET_SIZE = 231;
export function parseTyreSets(buffer: Buffer, header: PacketHeader): TyreSetsData {
  if (buffer.length !== TYRE_SETS_PACKET_SIZE) throw new PacketParseError("INVALID_SIZE", `Tyre Sets packet must be ${TYRE_SETS_PACKET_SIZE} bytes, received ${buffer.length}`);
  const carIndex=buffer.readUInt8(HEADER_SIZE), fittedIndex=buffer.readUInt8(HEADER_SIZE+201);
  const sets=Array.from({length:20},(_,index)=>{const o=HEADER_SIZE+1+index*10;return {index,actualCompound:buffer.readUInt8(o),visualCompound:buffer.readUInt8(o+1),wearPercent:buffer.readUInt8(o+2),available:buffer.readUInt8(o+3)===1,recommendedSession:buffer.readUInt8(o+4),lifeSpanLaps:buffer.readUInt8(o+5),usableLifeLaps:buffer.readUInt8(o+6),lapDeltaMs:buffer.readInt16LE(o+7),fitted:index===fittedIndex};});
  return {carIndex,fittedIndex,sets};
}
