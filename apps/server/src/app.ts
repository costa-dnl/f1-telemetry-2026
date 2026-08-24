import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import websocket from "@fastify/websocket";
import type { TelemetryDiagnostics } from "./telemetry/diagnostics/telemetry-diagnostics.js";
import type { TelemetryStateStore } from "./telemetry/state/telemetry-state-store.js";
import type { TelemetryPublisher } from "./realtime/telemetry-publisher.js";
import type { CaptureRecorder } from "./telemetry/ingestion/capture-recorder.js";
import { z } from "zod";

export async function buildApp(store: TelemetryStateStore, diagnostics: TelemetryDiagnostics, publisher: TelemetryPublisher, recorder?: CaptureRecorder) {
  const app = Fastify({ logger: true });
  await app.register(websocket);
  await app.register(fastifyStatic, {
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/public")
  });
  await app.register(fastifyStatic, {
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../assets/tracks"),
    prefix: "/tracks/",
    decorateReply: false
  });
  await app.register(fastifyStatic, {
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../assets"),
    prefix: "/brand/",
    decorateReply: false
  });
  app.get("/api/health", async () => ({ ok: true, connection: store.snapshot().connection }));
  app.get("/api/diagnostics", async () => ({ ...diagnostics.metrics, packetsPerSecond: diagnostics.packetsPerSecond(), connection: store.snapshot().connection }));
  app.get("/api/capture", async () => recorder?.status() ?? { recording: false, unavailable: true });
  app.post("/api/capture/start", async (request, reply) => {
    if (!recorder) return reply.code(503).send({ error: "Capture recorder unavailable" });
    const body = z.object({ label: z.string().max(80).optional() }).parse(request.body ?? {});
    try { return await recorder.start(body.label); } catch (error) { return reply.code(409).send({ error: error instanceof Error ? error.message : String(error) }); }
  });
  app.post("/api/capture/stop", async (_request, reply) => {
    if (!recorder) return reply.code(503).send({ error: "Capture recorder unavailable" });
    try { return await recorder.stop(); } catch (error) { return reply.code(409).send({ error: error instanceof Error ? error.message : String(error) }); }
  });
  app.get("/ws", { websocket: true }, (socket) => publisher.add(socket));
  return app;
}
