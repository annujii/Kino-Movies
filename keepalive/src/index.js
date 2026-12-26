export default {
  async fetch() {
    // Private cron-only worker: expose nothing publicly.
    return new Response("Not Found", { status: 404 });
  },

  async scheduled(_controller, env, ctx) {
    const url = env.HEALTH_URL;
    if (!url) return;

    const ping = async () => {
      const started = Date.now();
      try {
        const res = await fetch(url, {
          method: "GET",
          headers: { "User-Agent": "kinomovies-keepalive/1.0" },
          signal: AbortSignal.timeout(45000),
        });
        console.log(
          JSON.stringify({ event: "keepalive", status: res.status, ms: Date.now() - started })
        );
      } catch (err) {
        console.error(
          JSON.stringify({
            event: "keepalive_error",
            message: err instanceof Error ? err.message : String(err),
            ms: Date.now() - started,
          })
        );
      }
    };

    ctx.waitUntil(ping());
  },
};
