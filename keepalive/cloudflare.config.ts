import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "kinomovies-keepalive",
    entrypoint: "./src/index.js",
    compatibilityDate: "2026-12-25",
    observability: {
      enabled: true,
    },
    triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
    env: {
      HEALTH_URL: bindings.text(
        process.env.HEALTH_URL || "https://streamhub-api-qs71.onrender.com/api/health"
      ),
    },
  }),
});
