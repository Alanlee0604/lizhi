/**
 * Independent Cloudflare timer: POST the isolated xplan-kw Vercel probe.
 * Does not use Cloudflare Browser Rendering. Does not ingest.
 * STOP_AT is optional: unset means keep running. Do not inherit the
 * old 11/13 votes STOP_AT. Do not treat 推荐倒计时 or 第10期福利 as the end.
 */

const PROBE_TIMEOUT_MS = 110_000;

let inflight = false;

function parseStopAt(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value.trim());
  return Number.isFinite(ms) ? ms : null;
}

function shouldStop(stopAtMs, nowMs = Date.now()) {
  return stopAtMs != null && nowMs >= stopAtMs;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function missingEnv(env) {
  const required = ["PROBE_URL", "PROBE_TOKEN", "VERCEL_AUTOMATION_BYPASS_SECRET"];
  return required.filter((key) => !env[key] || !String(env[key]).trim());
}

export async function tick(env, nowMs = Date.now()) {
  const missing = missingEnv(env);
  if (missing.length) {
    return {
      ok: false,
      skipped: true,
      reason: `missing required env: ${missing.join(", ")}`,
      stopped: false,
    };
  }

  const stopAtMs = parseStopAt(env.STOP_AT);
  if (env.STOP_AT && String(env.STOP_AT).trim() && stopAtMs == null) {
    return {
      ok: false,
      skipped: true,
      reason: "STOP_AT is set but not a parseable timestamp; refusing to guess an end time",
      stopped: false,
    };
  }
  if (shouldStop(stopAtMs, nowMs)) {
    return {
      ok: true,
      skipped: true,
      reason: "STOP_AT reached; probe cron idle",
      stopped: true,
    };
  }
  if (inflight) {
    return {
      ok: false,
      skipped: true,
      reason: "previous probe still in flight",
      stopped: false,
    };
  }

  inflight = true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(env.PROBE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.PROBE_TOKEN}`,
          "x-vercel-protection-bypass": env.VERCEL_AUTOMATION_BYPASS_SECRET,
          "Content-Type": "application/json",
        },
        body: "{}",
        signal: controller.signal,
      });
      const body = (await response.text()).slice(0, 1500);
      return {
        ok: response.ok,
        skipped: false,
        stopped: false,
        status: response.status,
        body,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, skipped: false, stopped: false, reason: message };
  } finally {
    inflight = false;
  }
}

export default {
  async scheduled(_event, env) {
    const result = await tick(env);
    console.log("lizhi-xplan-kw-probe-cron", result.ok, result.skipped, result.stopped, result.status || result.reason);
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      const stopAtMs = parseStopAt(env.STOP_AT);
      return json({
        ok: true,
        worker: "lizhi-xplan-kw-probe-cron",
        stopped: shouldStop(stopAtMs),
        stopAtConfigured: Boolean(env.STOP_AT && String(env.STOP_AT).trim()),
        stopAtOptional: true,
        browser: false,
        metric: "heat",
      });
    }
    if (url.pathname === "/run" && request.method === "POST") {
      const result = await tick(env);
      return json(result, result.ok ? 200 : 503);
    }
    return json({ ok: false, error: "not_found", hint: "This worker runs on cron. GET /health for status." }, 404);
  },
};
