function shanghai(iso) {
  if (!iso) return "未提供";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function count(value) {
  if (value == null) return "未采集到";
  return Number(value).toLocaleString("zh-CN");
}

function cardClass(artistId) {
  if (String(artistId).includes("huangcancan")) return "card huangcancan";
  if (String(artistId).includes("anqi")) return "card anqi";
  return "card";
}

function latestSongs(state) {
  const views = state.views && typeof state.views === "object" ? Object.values(state.views) : [];
  return views
    .map((view) => view.latest)
    .filter(Boolean)
    .sort((a, b) => (a.rank || 999) - (b.rank || 999));
}

function render(state, health) {
  const edition = state.edition || {};
  const collector = state.collector || {};
  const auto = state.autoCollection || {};
  const enabled = auto.enabled === true || collector.autoEnabled === true;
  document.getElementById("eyebrow").textContent = [
    edition.show || "打歌2026·X舞台",
    edition.zone || "本周热力歌曲",
    edition.term || "",
  ]
    .filter(Boolean)
    .join(" · ");

  const banner = document.getElementById("auto-banner");
  if (enabled) {
    banner.className = "alert ok";
    banner.textContent = `自动采集已启用${collector.cadenceMinutes ? `（约每 ${collector.cadenceMinutes} 分钟）` : ""}。`;
  } else {
    banner.className = "alert";
    banner.textContent = `自动采集未启用。${auto.reason || collector.note || "页面只展示已入库样本，不会假装正在每 2 分钟检查。"}`;
  }

  const songs = latestSongs(state);
  document.getElementById("meta").innerHTML = [
    `本页刷新 ${shanghai(new Date().toISOString())}（北京时间）`,
    `源站更新 ${songs[0] ? shanghai(songs[0].sourceDisplayedUpdatedAt) : "未提供"}`,
    `最近入库 ${shanghai(collector.lastSuccessAt || collector.lastCheckAt)}`,
    `快照 ${Array.isArray(state.snapshots) ? state.snapshots.length : 0} 条`,
    state.metricLabel || "热力值",
  ].join(" · ");

  document.getElementById("cards").innerHTML = songs
    .map(
      (song) => `<article class="${cardClass(song.artistId)}">
        <p class="muted">${song.boardLabel || "本周热力歌曲"} · ${song.title || "歌曲未核验"}</p>
        <h2>${song.artist || song.artistId}</h2>
        <dl class="stats">
          <div><dt>热力值</dt><dd>${count(song.heat ?? song.total)}</dd></div>
          <div><dt>排名</dt><dd>${song.rank == null ? "未采集到" : song.rank}</dd></div>
        </dl>
        <p class="muted">源站 ${shanghai(song.sourceDisplayedUpdatedAt)} · 采集 ${shanghai(song.collectedAt)}</p>
      </article>`,
    )
    .join("");

  const body = document.getElementById("rows");
  if (songs.length === 0) {
    body.innerHTML = `<tr><td colspan="6">独立库当前没有本周热力歌曲样本。</td></tr>`;
  } else {
    body.innerHTML = songs
      .map(
        (song) => `<tr>
          <td>${song.rank == null ? "未采集到" : song.rank}</td>
          <td>${song.artist || ""}</td>
          <td>${song.title || ""}</td>
          <td>${count(song.heat ?? song.total)}</td>
          <td>${shanghai(song.sourceDisplayedUpdatedAt)}</td>
          <td>${shanghai(song.collectedAt)}</td>
        </tr>`,
      )
      .join("");
  }

  const sha = health && health.sha ? ` · 部署 ${health.sha.slice(0, 12)}` : "";
  document.getElementById("foot").textContent =
    `本站跑在 Cloudflare Workers Static Assets，不写 votes.alan0828.cloud，不改旧站 DNS/SSO/SuperLIVE。自动采集${enabled ? "已启用" : "未启用"}${sha}。`;
}

async function boot() {
  try {
    const [stateRes, healthRes] = await Promise.all([fetch("/api/state", { cache: "no-store" }), fetch("/health", { cache: "no-store" })]);
    if (!stateRes.ok) throw new Error(`state HTTP ${stateRes.status}`);
    const state = await stateRes.json();
    const health = healthRes.ok ? await healthRes.json() : null;
    if (!state.ok) throw new Error("state not ok");
    render(state, health);
  } catch (error) {
    document.getElementById("auto-banner").textContent = `历史数据暂时读不到：${error.message}。不使用模拟数字填补。`;
    document.getElementById("rows").innerHTML = `<tr><td colspan="6">未能读取独立库。</td></tr>`;
  }
}

boot();
