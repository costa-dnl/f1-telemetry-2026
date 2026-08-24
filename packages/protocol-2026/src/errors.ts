export type PacketErrorCode =
  | "BUFFER_TOO_SHORT"
  | "UNSUPPORTED_FORMAT"
  | "UNSUPPORTED_PACKET"
  | "UNSUPPORTED_VERSION"
  | "INVALID_SIZE"
  | "INVALID_PLAYER_INDEX";

export class PacketParseError extends Error {
  constructor(public readonly code: PacketErrorCode, message: string) {
    super(message);
    this.name = "PacketParseError";
  }
}
