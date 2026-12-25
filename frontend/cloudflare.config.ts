import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "streamhub-web",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-25",
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      INTERNAL_API_BASE: bindings.text(
        process.env.INTERNAL_API_BASE || "https://streamhub-api-qs71.onrender.com"
      ),
      ...(process.env.NEXT_PUBLIC_SITE_URL
        ? { NEXT_PUBLIC_SITE_URL: bindings.text(process.env.NEXT_PUBLIC_SITE_URL) }
        : {}),
    },
  }),
});
