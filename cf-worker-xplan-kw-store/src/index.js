/**
 * Isolated store for 本周热力歌曲 heat values.
 * Independent D1 lizhi-xplan-kw. Must not write xianda-p9-votes / votes.alan0828.cloud.
 */

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function asPositiveInt(value) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function asString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function unauthorized() {
  return json({ ok: false, error: "unauthorized" }, 401);
}

function authorized(request, env) {
  const header = request.headers.get("authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  return Boolean(env.INGEST_TOKEN && token && token === env.INGEST_TOKEN);
}

async function metaGet(db, key) {
  const row = await db.prepare("SELECT value FROM meta WHERE key = ?").bind(key).first();
  return row?.value || null;
}

async function metaSet(db, key, value) {
  await db
    .prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, value)
    .run();
}

function snapshotJson(row) {
  return {
    id: row.id,
    artistId: row.artist_id,
    artist: row.artist,
    title: row.title,
    board: row.board,
    period: row.period,
    metric: "heat",
    heat: row.total,
    total: row.total,
    rank: row.rank,
    platforms: {
      aiLizhi: row.ai_lizhi,
      kugou: row.kugou,
      qqMusic: row.qq_music,
    },
    sourceDisplayedUpdatedAt: row.source_displayed_updated_at,
    collectedAt: row.collected_at,
    origin: row.origin,
    liveCollector: row.live_collector === 1,
    provenance: {
      observer: row.observer,
      notes: row.notes,
      rawExcerpt: row.raw_excerpt,
      sourceId: row.source_id,
    },
  };
}

async function handleState(env) {
  const currentPeriod = await metaGet(env.DB, "current_period");
  const previousPeriod = await metaGet(env.DB, "previous_period");
  const isolatedAt = await metaGet(env.DB, "isolated_at");
  const snapQuery = currentPeriod
    ? env.DB.prepare("SELECT * FROM snapshots WHERE period = ? ORDER BY source_displayed_updated_at DESC, collected_at DESC LIMIT 500").bind(currentPeriod)
    : env.DB.prepare("SELECT * FROM snapshots ORDER BY source_displayed_updated_at DESC, collected_at DESC LIMIT 500");
  const { results: snapshotRows } = await snapQuery.all();
  const { results: attemptRows } = await env.DB.prepare(
    "SELECT * FROM attempts ORDER BY at DESC LIMIT 200",
  ).all();

  const views = {};
  for (const row of snapshotRows || []) {
    if (views[row.artist_id]) continue;
    views[row.artist_id] = {
      displayName: row.artist || row.artist_id,
      songTitle: row.title,
      board: row.board,
      boardLabel: "本周热力歌曲",
      latest: snapshotJson(row),
    };
  }

  const latestAttempt = attemptRows?.[0];
  const latestOk = (attemptRows || []).find((row) => row.ingested === 1);
  return json({
    ok: true,
    timezone: "Asia/Shanghai",
    metric: "heat",
    metricLabel: "热力值",
    edition: {
      show: "打歌2026·X舞台",
      zone: "本周热力歌曲",
      term: currentPeriod,
    },
    isolation: {
      currentPeriod,
      previousPeriod,
      changed: Boolean(previousPeriod && previousPeriod !== currentPeriod),
      isolatedAt,
    },
    collector: {
      lastCheckAt: latestAttempt?.at || null,
      lastSuccessAt: latestOk?.at || null,
      lastKind: latestOk ? "ingest" : latestAttempt?.kind || null,
      cadenceMinutes: 10,
      autoEnabled: true,
      host: "external-grok-bot",
      cloudflareCron: false,
      browserRun: false,
      note: "外部 Grok Bot 约每 10 分钟用正常浏览器采集公开 DOM 并入库。不是 Cloudflare Cron，也未启用 Browser Rendering。本 Worker 不能自证该外部任务永远健康。",
    },
    autoCollection: {
      enabled: true,
      cadenceMinutes: 10,
      host: "external-grok-bot",
      cloudflareCron: false,
      browserRun: false,
      reason: null,
      note: "配置已启用：外部 Grok Bot 约每 10 分钟采集。Worker cron 未调度。状态以最近成功入库时间为准；超过约 20 分钟没有新入库视为可能延迟。",
    },
    views,
    snapshots: (snapshotRows || []).map(snapshotJson),
    attempts: (attemptRows || []).map((row) => ({
      id: row.id,
      at: row.at,
      artistId: row.artist_id,
      rawExcerpt: row.raw_excerpt,
      kind: row.kind,
      ingested: row.ingested === 1,
      message: row.message,
      http_status: row.http_status,
    })),
  });
}

async function handleIngest(request, env) {
  if (!authorized(request, env)) return unauthorized();
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const artistId = asString(body.artistId);
  const total = asPositiveInt(body.heat ?? body.total);
  const sourceDisplayedUpdatedAt = asString(body.sourceDisplayedUpdatedAt);
  const collectedAt = asString(body.collectedAt);
  const period = asString(body.period) || "unknown-period";
  const board = asString(body.board) || "weekly-heat";
  if (!artistId || !total || !sourceDisplayedUpdatedAt || !collectedAt) {
    return json({ ok: false, error: "need artistId, positive heat/total, sourceDisplayedUpdatedAt, collectedAt" }, 400);
  }
  if (board !== "weekly-heat") {
    return json({ ok: false, error: "this store only accepts weekly-heat" }, 400);
  }

  const currentPeriod = await metaGet(env.DB, "current_period");
  let periodChanged = false;
  if (currentPeriod && currentPeriod !== period) {
    periodChanged = true;
    await metaSet(env.DB, "previous_period", currentPeriod);
    await metaSet(env.DB, "isolated_at", collectedAt);
  }
  await metaSet(env.DB, "current_period", period);

  const platforms = body.platforms && typeof body.platforms === "object" ? body.platforms : {};
  const id = `${period}::${artistId}::${sourceDisplayedUpdatedAt}`;
  const attemptId = crypto.randomUUID();
  let status = 201;
  let ingested = 1;
  let message = periodChanged ? "period_isolated_new_sample" : "inserted";
  try {
    await env.DB.prepare(
      `INSERT INTO snapshots (
        id, period, board, artist_id, artist, title, total, rank,
        ai_lizhi, kugou, qq_music, source_displayed_updated_at, collected_at,
        origin, live_collector, raw_excerpt, observer, source_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        period,
        board,
        artistId,
        asString(body.artist),
        asString(body.title),
        total,
        asPositiveInt(body.rank),
        asPositiveInt(platforms.aiLizhi),
        asPositiveInt(platforms.kugou),
        asPositiveInt(platforms.qqMusic),
        sourceDisplayedUpdatedAt,
        collectedAt,
        asString(body.origin) || "public_html",
        body.liveCollector === false ? 0 : 1,
        asString(body.rawExcerpt),
        asString(body.observer) || "vercel_function_chromium",
        asString(body.sourceId) || "yobang-x-plan-kw",
        asString(body.notes),
      )
      .run();
  } catch (error) {
    const text = String(error?.message || error);
    if (/UNIQUE/i.test(text)) {
      status = 200;
      message = periodChanged ? "period_isolated_duplicate_source" : "duplicate_source";
    } else {
      ingested = 0;
      status = 500;
      message = text.slice(0, 300);
    }
  }

  await env.DB.prepare(
    `INSERT INTO attempts (id, at, period, board, artist_id, raw_excerpt, kind, ingested, message, http_status, total, rank)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      attemptId,
      collectedAt,
      period,
      board,
      artistId,
      asString(body.rawExcerpt),
      periodChanged ? "period_isolation" : "ingest",
      ingested,
      message,
      status,
      total,
      asPositiveInt(body.rank),
    )
    .run();

  return json(
    {
      ok: ingested === 1,
      status,
      duplicate: status === 200,
      periodChanged,
      period,
      metric: "heat",
      heat: total,
    },
    status === 500 ? 500 : status,
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "authorization,content-type",
        },
      });
    }
    if (url.pathname === "/api/state" && request.method === "GET") return handleState(env);
    if (url.pathname === "/api/ingest" && request.method === "POST") return handleIngest(request, env);
    if (url.pathname === "/health") {
      return json({
        ok: true,
        worker: "lizhi-xplan-kw-store",
        metric: "heat",
        votes: false,
        autoCollection: {
          enabled: true,
          cadenceMinutes: 10,
          host: "external-grok-bot",
          cloudflareCron: false,
          browserRun: false,
        },
      });
    }
    return json({ ok: false, error: "not_found" }, 404);
  },
};
