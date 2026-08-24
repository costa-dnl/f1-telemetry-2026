import { HEADER_SIZE, PACKET_FORMAT, PacketId } from "../src/index.js";

export function writeHeader(buffer: Buffer, packetId: PacketId, playerIndex = 2, frame = 10, sessionUid = 42n) {
  buffer.writeUInt16LE(PACKET_FORMAT, 0);
  buffer.writeUInt8(26, 2);
  buffer.writeUInt8(1, 3);
  buffer.writeUInt8(0, 4);
  buffer.writeUInt8(1, 5);
  buffer.writeUInt8(packetId, 6);
  buffer.writeBigUInt64LE(sessionUid, 7);
  buffer.writeFloatLE(12.5, 15);
  buffer.writeUInt32LE(frame, 19);
  buffer.writeUInt32LE(frame, 23);
  buffer.writeUInt8(playerIndex, 27);
  buffer.writeUInt8(255, 28);
  return buffer;
}

export { HEADER_SIZE };
