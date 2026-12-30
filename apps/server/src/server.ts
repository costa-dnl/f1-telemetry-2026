import { loadConfig } from "./config/config.js";
import { buildApp } from "./app.js";
import { TelemetryDiagnostics } from "./telemetry/diagnostics/telemetry-diagnostics.js";
import { UdpReceiver } from "./telemetry/ingestion/udp-receiver.js";
import { TelemetryIngestor } from "./telemetry/ingestion/telemetry-ingestor.js";
import { CaptureRecorder } from "./telemetry/ingestion/capture-recorder.js";
import { ConnectionMonitor } from "./telemetry/state/connection-monitor.js";
import { TelemetryStateStore } from "./telemetry/state/telemetry-state-store.js";
import { TelemetryPublisher } from "./realtime/telemetry-publisher.js";
import { RaceEngineer } from "./engineer/race-engineer.js";

const config = loadConfig();
const diagnostics = new TelemetryDiagnostics();
const connection = new ConnectionMonitor(config.TELEMETRY_TIMEOUT_MS);
const store = new TelemetryStateStore(connection, diagnostics);
const receiver = new UdpReceiver(config.UDP_HOST, config.UDP_PORT);
const recorder = new CaptureRecorder(receiver, config.TELEMETRY_CAPTURE_DIR);
new TelemetryIngestor(receiver, store, diagnostics);
const engineer = new RaceEngineer();
const publisher = new TelemetryPublisher(store, config.SNAPSHOT_RATE_HZ, engineer);
const app = await buildApp(store, diagnostics, publisher, recorder);

receiver.on("receiverError", (error) => app.log.error(error, "UDP receiver error"));
await receiver.listen();
app.log.info(`UDP telemetry listening on ${config.UDP_HOST}:${config.UDP_PORT}`);
publisher.start();
await app.listen({ host: config.HTTP_HOST, port: config.HTTP_PORT });

async function shutdown() {
  publisher.stop();
  await receiver.close();
  await recorder.close();
  await app.close();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
