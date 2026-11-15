/**
 * Isolated weekly-heat public site. Serves static assets and proxies
 * GET /api/state from lizhi-xplan-kw-store. Does not ingest. Does not
 * bind the p9 votes database.
 */

const STORE_STATE = "https://lizhi-xplan-kw-store.alanlee0604.workers.dev/api/state";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({
        ok: true,
        worker: "lizhi-xplan-kw",
        metric: "heat",
        autoCollection: false,
        sha: env.BUILD_SHA || null,
      });
    }
    if (url.pathname === "/api/state") {
      const response = await fetch(STORE_STATE, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      return new Response(response.body, {
        status: response.status,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return json({ ok: false, error: "assets_missing" }, 500);
  },
};
