/**
 * Isolated weekly-heat public site. Serves the dashboard files and proxies
 * GET /api/state from lizhi-xplan-kw-store. Does not ingest. Does not
 * bind the p9 votes database.
 *
 * Cloudflare's assets-upload API requires a short-lived JWT Authorization
 * header that this connector cannot send, so the same public/ files are
 * inlined and served by the Worker. wrangler.toml still declares [assets]
 * for a future Wrangler deploy.
 */

const STORE_STATE = "https://lizhi-xplan-kw-store.alanlee0604.workers.dev/api/state";
const FILES = {"/index.html": "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n  <head>\n    <meta charset=\"utf-8\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n    <title>本周热力歌曲 · 独立观测</title>\n    <meta name=\"description\" content=\"独立只读站。展示本周热力歌曲公开热力值，不是鲜打票，也不是第10期福利。\" />\n    <link rel=\"stylesheet\" href=\"/styles.css\" />\n  </head>\n  <body>\n    <main class=\"dash\">\n      <p class=\"eyebrow\" id=\"eyebrow\">打歌2026·X舞台 · 本周热力歌曲</p>\n      <h1>本周热力歌曲 · 独立观测</h1>\n      <p class=\"lede\">\n        只读独立库，展示<strong>本周热力歌曲</strong>公开<strong>热力值</strong>，不是已揭榜鲜打票，也不是第10期福利。\n        源站更新时间与采集时间均为 Asia/Shanghai。分端热力仅当详情实际显示时才记录。\n      </p>\n      <p class=\"alert\" id=\"auto-banner\">正在读取采集状态…</p>\n      <p class=\"meta\" id=\"meta\">正在读取独立库…</p>\n      <section class=\"cards\" id=\"cards\" aria-label=\"当前热力值\"></section>\n      <section>\n        <h2>源站去重快照</h2>\n        <p class=\"muted\">独立库 UNIQUE(period, artist_id, source_displayed_updated_at)。相同源时间只留一条。热力值缺失显示未采集到，不写成 0。</p>\n        <div class=\"table-wrap\">\n          <table>\n            <thead>\n              <tr>\n                <th>排名</th>\n                <th>歌手</th>\n                <th>歌曲</th>\n                <th>热力值</th>\n                <th>源站时间</th>\n                <th>采集时间</th>\n              </tr>\n            </thead>\n            <tbody id=\"rows\">\n              <tr>\n                <td colspan=\"6\">正在读取…</td>\n              </tr>\n            </tbody>\n          </table>\n        </div>\n      </section>\n      <footer>\n        <p class=\"muted\" id=\"foot\">\n          本站跑在 Cloudflare Workers Static Assets，不写 votes.alan0828.cloud，不改旧站 DNS/SSO/SuperLIVE。\n        </p>\n      </footer>\n    </main>\n    <script src=\"/app.js\"></script>\n  </body>\n</html>\n", "/styles.css": ":root {\n  color-scheme: dark;\n  --bg: #071018;\n  --card: #0e1a24;\n  --fg: #e8f1f8;\n  --muted: #8aa0b3;\n  --line: rgba(255, 255, 255, 0.08);\n  --accent: #7dd3fc;\n  --pink: #f9a8d4;\n  --ok: #34d399;\n}\n\n* {\n  box-sizing: border-box;\n}\n\nhtml,\nbody {\n  margin: 0;\n  padding: 0;\n  background: radial-gradient(1200px 600px at 10% -10%, #123047 0%, var(--bg) 55%);\n  color: var(--fg);\n  font-family: ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", sans-serif;\n  line-height: 1.5;\n}\n\n.dash {\n  max-width: 1080px;\n  margin: 0 auto;\n  padding: 28px 16px 72px;\n}\n\nh1,\nh2 {\n  font-weight: 600;\n  letter-spacing: -0.02em;\n}\n\nh1 {\n  font-size: 1.7rem;\n  margin: 0.2rem 0 0.5rem;\n}\n\nh2 {\n  font-size: 1.15rem;\n  margin: 0 0 8px;\n}\n\n.eyebrow,\n.muted,\n.lede,\n.meta,\np {\n  color: var(--muted);\n}\n\n.lede {\n  max-width: 46rem;\n}\n\n.meta {\n  font-size: 0.88rem;\n}\n\n.alert {\n  border: 1px solid rgba(251, 191, 36, 0.35);\n  background: rgba(251, 191, 36, 0.08);\n  color: #ffe9b0;\n  border-radius: 12px;\n  padding: 12px 14px;\n}\n\n.alert.ok {\n  border-color: rgba(52, 211, 153, 0.35);\n  background: rgba(52, 211, 153, 0.08);\n  color: #bbf7d0;\n}\n\n.cards {\n  display: grid;\n  gap: 14px;\n  grid-template-columns: 1fr;\n  margin: 22px 0;\n}\n\n@media (min-width: 820px) {\n  .cards {\n    grid-template-columns: 1fr 1fr 1fr;\n  }\n}\n\n.card {\n  background: linear-gradient(180deg, rgba(255, 255, 255, 0.03), transparent), var(--card);\n  border: 1px solid var(--line);\n  border-radius: 18px;\n  padding: 16px 18px;\n}\n\n.card h2 {\n  margin: 0.1rem 0 0;\n  color: #fde68a;\n}\n\n.card.huangcancan h2 {\n  color: var(--pink);\n}\n\n.card.anqi h2 {\n  color: var(--accent);\n}\n\n.stats {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 10px;\n  margin: 14px 0 10px;\n}\n\n.stats div {\n  background: rgba(0, 0, 0, 0.22);\n  border: 1px solid var(--line);\n  border-radius: 14px;\n  padding: 10px 12px;\n}\n\n.stats dt {\n  color: var(--muted);\n  font-size: 0.8rem;\n}\n\n.stats dd {\n  margin: 0;\n  font-size: 1.45rem;\n  letter-spacing: -0.03em;\n  color: var(--fg);\n}\n\n.table-wrap {\n  overflow: auto;\n  border: 1px solid var(--line);\n  border-radius: 14px;\n}\n\ntable {\n  width: 100%;\n  border-collapse: collapse;\n  font-size: 0.86rem;\n  min-width: 720px;\n}\n\nth,\ntd {\n  text-align: left;\n  padding: 8px;\n  border-bottom: 1px solid var(--line);\n  white-space: nowrap;\n}\n\nth {\n  color: var(--muted);\n  font-weight: 500;\n}\n\ncode {\n  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;\n  font-size: 0.92em;\n  color: var(--accent);\n}\n", "/app.js": "function shanghai(iso) {\n  if (!iso) return \"未提供\";\n  const date = new Date(iso);\n  if (Number.isNaN(date.getTime())) return iso;\n  return new Intl.DateTimeFormat(\"zh-CN\", {\n    timeZone: \"Asia/Shanghai\",\n    year: \"numeric\",\n    month: \"2-digit\",\n    day: \"2-digit\",\n    hour: \"2-digit\",\n    minute: \"2-digit\",\n    second: \"2-digit\",\n    hourCycle: \"h23\",\n  }).format(date);\n}\n\nfunction count(value) {\n  if (value == null) return \"未采集到\";\n  return Number(value).toLocaleString(\"zh-CN\");\n}\n\nfunction cardClass(artistId) {\n  if (String(artistId).includes(\"huangcancan\")) return \"card huangcancan\";\n  if (String(artistId).includes(\"anqi\")) return \"card anqi\";\n  return \"card\";\n}\n\nfunction latestSongs(state) {\n  const views = state.views && typeof state.views === \"object\" ? Object.values(state.views) : [];\n  return views\n    .map((view) => view.latest)\n    .filter(Boolean)\n    .sort((a, b) => (a.rank || 999) - (b.rank || 999));\n}\n\nfunction render(state, health) {\n  const edition = state.edition || {};\n  const collector = state.collector || {};\n  const auto = state.autoCollection || {};\n  const enabled = auto.enabled === true || collector.autoEnabled === true;\n  document.getElementById(\"eyebrow\").textContent = [\n    edition.show || \"打歌2026·X舞台\",\n    edition.zone || \"本周热力歌曲\",\n    edition.term || \"\",\n  ]\n    .filter(Boolean)\n    .join(\" · \");\n\n  const banner = document.getElementById(\"auto-banner\");\n  if (enabled) {\n    banner.className = \"alert ok\";\n    banner.textContent = `自动采集已启用${collector.cadenceMinutes ? `（约每 ${collector.cadenceMinutes} 分钟）` : \"\"}。`;\n  } else {\n    banner.className = \"alert\";\n    banner.textContent = `自动采集未启用。${auto.reason || collector.note || \"页面只展示已入库样本，不会假装正在每 2 分钟检查。\"}`;\n  }\n\n  const songs = latestSongs(state);\n  document.getElementById(\"meta\").innerHTML = [\n    `本页刷新 ${shanghai(new Date().toISOString())}（北京时间）`,\n    `源站更新 ${songs[0] ? shanghai(songs[0].sourceDisplayedUpdatedAt) : \"未提供\"}`,\n    `最近入库 ${shanghai(collector.lastSuccessAt || collector.lastCheckAt)}`,\n    `快照 ${Array.isArray(state.snapshots) ? state.snapshots.length : 0} 条`,\n    state.metricLabel || \"热力值\",\n  ].join(\" · \");\n\n  document.getElementById(\"cards\").innerHTML = songs\n    .map(\n      (song) => `<article class=\"${cardClass(song.artistId)}\">\n        <p class=\"muted\">${song.boardLabel || \"本周热力歌曲\"} · ${song.title || \"歌曲未核验\"}</p>\n        <h2>${song.artist || song.artistId}</h2>\n        <dl class=\"stats\">\n          <div><dt>热力值</dt><dd>${count(song.heat ?? song.total)}</dd></div>\n          <div><dt>排名</dt><dd>${song.rank == null ? \"未采集到\" : song.rank}</dd></div>\n        </dl>\n        <p class=\"muted\">源站 ${shanghai(song.sourceDisplayedUpdatedAt)} · 采集 ${shanghai(song.collectedAt)}</p>\n      </article>`,\n    )\n    .join(\"\");\n\n  const body = document.getElementById(\"rows\");\n  if (songs.length === 0) {\n    body.innerHTML = `<tr><td colspan=\"6\">独立库当前没有本周热力歌曲样本。</td></tr>`;\n  } else {\n    body.innerHTML = songs\n      .map(\n        (song) => `<tr>\n          <td>${song.rank == null ? \"未采集到\" : song.rank}</td>\n          <td>${song.artist || \"\"}</td>\n          <td>${song.title || \"\"}</td>\n          <td>${count(song.heat ?? song.total)}</td>\n          <td>${shanghai(song.sourceDisplayedUpdatedAt)}</td>\n          <td>${shanghai(song.collectedAt)}</td>\n        </tr>`,\n      )\n      .join(\"\");\n  }\n\n  const sha = health && health.sha ? ` · 部署 ${health.sha.slice(0, 12)}` : \"\";\n  document.getElementById(\"foot\").textContent =\n    `本站跑在 Cloudflare Workers Static Assets，不写 votes.alan0828.cloud，不改旧站 DNS/SSO/SuperLIVE。自动采集${enabled ? \"已启用\" : \"未启用\"}${sha}。`;\n}\n\nasync function boot() {\n  try {\n    const [stateRes, healthRes] = await Promise.all([fetch(\"/api/state\", { cache: \"no-store\" }), fetch(\"/health\", { cache: \"no-store\" })]);\n    if (!stateRes.ok) throw new Error(`state HTTP ${stateRes.status}`);\n    const state = await stateRes.json();\n    const health = healthRes.ok ? await healthRes.json() : null;\n    if (!state.ok) throw new Error(\"state not ok\");\n    render(state, health);\n  } catch (error) {\n    document.getElementById(\"auto-banner\").textContent = `历史数据暂时读不到：${error.message}。不使用模拟数字填补。`;\n    document.getElementById(\"rows\").innerHTML = `<tr><td colspan=\"6\">未能读取独立库。</td></tr>`;\n  }\n}\n\nboot();\n"};
const TYPES = {"/styles.css": "text/css; charset=utf-8", "/app.js": "text/javascript; charset=utf-8"};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function fileResponse(pathname) {
  const key = pathname === "" || pathname === "/" ? "/index.html" : pathname;
  const body = FILES[key];
  if (body == null) return null;
  return new Response(body, {
    headers: {
      "content-type": TYPES[key] || "text/html; charset=utf-8",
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
      const storeRequest = new Request("https://lizhi-xplan-kw-store/api/state", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const response = env.STORE
        ? await env.STORE.fetch(storeRequest)
        : await fetch(STORE_STATE, {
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
    if (env.ASSETS) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    const inline = fileResponse(url.pathname);
    if (inline) return inline;
    return json({ ok: false, error: "not_found" }, 404);
  },
};
