import dgram, { type RemoteInfo } from "node:dgram";
import { EventEmitter } from "node:events";

export interface UdpDatagram { buffer: Buffer; remote: RemoteInfo; receivedAt: number }

export class UdpReceiver extends EventEmitter {
  private readonly socket = dgram.createSocket("udp4");

  constructor(private readonly host: string, private readonly port: number) {
    super();
    this.socket.on("message", (buffer, remote) => this.emit("datagram", { buffer, remote, receivedAt: Date.now() } satisfies UdpDatagram));
    this.socket.on("error", (error) => this.emit("receiverError", error));
  }

  listen(): Promise<void> {
    return new Promise((resolve, reject) => {
      const onError = (error: Error) => { this.socket.off("listening", onListening); reject(error); };
      const onListening = () => { this.socket.off("error", onError); resolve(); };
      this.socket.once("error", onError);
      this.socket.once("listening", onListening);
      this.socket.bind(this.port, this.host);
    });
  }

  close(): Promise<void> {
    return new Promise((resolve) => this.socket.close(() => resolve()));
  }
}
