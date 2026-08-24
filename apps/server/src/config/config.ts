import { z } from "zod";

const configSchema = z.object({
  HTTP_HOST: z.string().default("0.0.0.0"),
  HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  UDP_HOST: z.string().default("0.0.0.0"),
  UDP_PORT: z.coerce.number().int().min(1).max(65535).default(20777),
  TELEMETRY_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),
  SNAPSHOT_RATE_HZ: z.coerce.number().int().min(1).max(60).default(20),
  TELEMETRY_CAPTURE_DIR: z.string().min(1).default("recordings-protected")
});

export type AppConfig = ReturnType<typeof loadConfig>;

export function loadConfig(environment: NodeJS.ProcessEnv = process.env) {
  return configSchema.parse(environment);
}
