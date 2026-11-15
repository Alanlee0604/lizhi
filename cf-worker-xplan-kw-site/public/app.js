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

function shanghaiClock(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function count(value) {
  if (value == null) return "未采集到";
  return Number(value).toLocaleString("zh-CN");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function cardClass(artistId) {
  if (String(artistId).includes("huangcancan")) return "card huangcancan";
  if (/(^|:)anqi$/.test(String(artistId))) return "card anqi";
  return "card";
}

function latestSongs(state) {
  const views = state.views && typeof state.views === "object" ? Object.values(state.views) : [];
  return views
    .map((view) => view.latest)
    .filter(Boolean)
    .sort((a, b) => (a.rank || 999) - (b.rank || 999));
}

const HEAT_COLORS = {
  "weekly-heat:huangcancan": "#f9a8d4",
  "weekly-heat:anqi": "#7dd3fc",
  "weekly-heat:caoyang": "#fde68a",
  "weekly-heat:chenyanxi-zaoan": "#86efac",
  "weekly-heat:baixiaobai": "#c4b5fd",
  "weekly-heat:gebilaofan": "#fdba74",
};

function heatValue(snap) {
  if (!snap) return null;
  const n = snap.heat ?? snap.total;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function isEmphasized(artistId) {
  return /huangcancan/.test(artistId) || /(^|:)anqi$/.test(artistId);
}

function sourceTimes(snapshots) {
  const times = [...new Set(snapshots.map((snap) => snap.sourceDisplayedUpdatedAt).filter(Boolean))];
  return times.sort((a, b) => Date.parse(a) - Date.parse(b));
}

function heatSeries(snapshots) {
  const times = sourceTimes(snapshots);
  const byId = new Map();
  for (const snap of snapshots) {
    const rows = byId.get(snap.artistId) || [];
    rows.push(snap);
    byId.set(snap.artistId, rows);
  }
  const series = [...byId.entries()].map(([artistId, rows]) => {
    const latest = [...rows].sort((a, b) => Date.parse(b.sourceDisplayedUpdatedAt) - Date.parse(a.sourceDisplayedUpdatedAt))[0];
    const atTime = new Map(rows.map((row) => [row.sourceDisplayedUpdatedAt, row]));
    return {
      artistId,
      artist: latest.artist || artistId,
      title: latest.title || "",
      rank: latest.rank ?? null,
      emphasized: isEmphasized(artistId),
      color: HEAT_COLORS[artistId] || "#94a3b8",
      values: times.map((time) => heatValue(atTime.get(time))),
    };
  });
  series.sort((a, b) => {
    if (a.emphasized !== b.emphasized) return a.emphasized ? -1 : 1;
    return (a.rank || 999) - (b.rank || 999);
  });
  return series;
}

function timeXs(times, width, pad) {
  const ms = times.map((time) => Date.parse(time));
  const min = ms[0] ?? 0;
  const max = ms[ms.length - 1] ?? min;
  const span = Math.max(1, max - min);
  return ms.map((t) => pad + ((t - min) / span) * (width - 2 * pad));
}

function heatPath(values, xs, min, span, height, pad) {
  let d = "";
  let drawing = false;
  values.forEach((value, i) => {
    if (value == null) {
      drawing = false;
      return;
    }
    const y = pad + (1 - (value - min) / span) * (height - 2 * pad);
    d += `${drawing ? " L" : "M"}${xs[i].toFixed(1)} ${y.toFixed(1)}`;
    drawing = true;
  });
  return d;
}

function visibleExtent(series, visibleIds) {
  const vals = series.filter((item) => visibleIds.has(item.artistId)).flatMap((item) => item.values.filter((value) => value != null));
  if (!vals.length) return null;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return { min, max, span: Math.max(1, max - min) };
}

function sourceGapNotes(times, cadenceMinutes = 10) {
  const notes = [];
  const thresholdMs = cadenceMinutes * 1.5 * 60 * 1000;
  for (let i = 1; i < times.length; i++) {
    const gap = Date.parse(times[i]) - Date.parse(times[i - 1]);
    if (gap > thresholdMs) {
      const minutes = Math.round(gap / 60000);
      notes.push(
        `源站 ${shanghaiClock(times[i - 1])} 与 ${shanghaiClock(times[i])} 间隔约 ${minutes} 分钟，大于采集节奏；连线只连接两端已入库热力值，不表示期间有观测，也不把缺口画成 0。`,
      );
    }
  }
  return notes;
}

function missingPointNotes(series, times) {
  const notes = [];
  for (const item of series) {
    item.values.forEach((value, i) => {
      if (value == null) notes.push(`${item.artist}《${item.title}》在源站 ${shanghaiClock(times[i])} 未采集到，保持缺口，不画 0。`);
    });
  }
  return notes;
}

function collectionStatus(state, nowMs) {
  const auto = state.autoCollection || {};
  const collector = state.collector || {};
  const enabled = auto.enabled === true || collector.autoEnabled === true;
  const cadenceMinutes = enabled
    ? typeof auto.cadenceMinutes === "number"
      ? auto.cadenceMinutes
      : typeof collector.cadenceMinutes === "number"
        ? collector.cadenceMinutes
        : null
    : null;
  const lastSuccessAt = collector.lastSuccessAt || null;
  const staleAfterMinutes = cadenceMinutes && cadenceMinutes > 0 ? cadenceMinutes * 2 : null;
  const lagMinutes = lastSuccessAt && staleAfterMinutes ? (nowMs - Date.parse(lastSuccessAt)) / 60000 : null;
  const delayed = Boolean(enabled && lagMinutes != null && !Number.isNaN(lagMinutes) && lagMinutes > staleAfterMinutes);
  return {
    enabled,
    cadenceMinutes,
    host: enabled ? auto.host || collector.host || null : null,
    lastSuccessAt,
    delayed,
    lagMinutes,
    staleAfterMinutes,
    reason: auto.reason || collector.note || "页面只展示已入库样本，不会假装正在每 2 分钟检查。",
  };
}

function bannerText(status) {
  if (!status.enabled) return `自动采集未启用。${status.reason || ""}`;
  const cadence = status.cadenceMinutes ? `约每 ${status.cadenceMinutes} 分钟` : "已配置外部采集节奏";
  const host = status.host === "external-grok-bot" ? "外部 Grok Bot 正常浏览器任务" : status.host || "外部采集任务";
  const last = status.lastSuccessAt ? `最近成功入库 ${shanghai(status.lastSuccessAt)}（北京时间）` : "尚未看到成功入库时间";
  const delay = status.delayed
    ? `距最近入库约 ${Math.round(status.lagMinutes || 0)} 分钟，超过约 ${status.staleAfterMinutes} 分钟阈值，视为可能延迟。`
    : `超过约 ${status.staleAfterMinutes} 分钟没有新入库时视为可能延迟。`;
  return `自动采集已启用（${cadence}，${host}）。${last}。不是 Cloudflare Cron，也未启用 Browser Rendering。本页不能自证该外部任务永远健康。${delay}`;
}

const chartState = {
  times: [],
  series: [],
  xs: [],
  visible: new Set(),
  width: 840,
  height: 280,
  pad: 46,
};

function selectedVisible() {
  const boxes = [...document.querySelectorAll("#chart-legend input[type=checkbox]")];
  if (boxes.length === 0) return new Set(chartState.series.map((item) => item.artistId));
  return new Set(boxes.filter((box) => box.checked).map((box) => box.value));
}

function renderLegend() {
  const legend = document.getElementById("chart-legend");
  const current = selectedVisible();
  legend.innerHTML = chartState.series
    .map((item) => {
      const checked = current.size === 0 || current.has(item.artistId) ? "checked" : "";
      return `<label class="${item.emphasized ? "emphasized" : ""}">
        <input type="checkbox" value="${escapeHtml(item.artistId)}" ${checked} />
        <i class="${item.emphasized ? "thick" : ""}" style="background:${item.color}"></i>
        ${escapeHtml(item.artist)}《${escapeHtml(item.title)}》
      </label>`;
    })
    .join("");
  legend.querySelectorAll("input").forEach((box) => {
    box.addEventListener("change", () => drawChart());
  });
}

function drawChart() {
  const svg = document.getElementById("heat-chart");
  const tip = document.getElementById("chart-tip");
  const gaps = document.getElementById("chart-gaps");
  const { times, series, width, height, pad } = chartState;
  const visible = selectedVisible();
  chartState.visible = visible;
  const xs = timeXs(times, width, pad);
  chartState.xs = xs;
  const extent = visibleExtent(series, visible);
  const notes = [...sourceGapNotes(times, 10), ...missingPointNotes(series.filter((item) => visible.has(item.artistId)), times)];
  gaps.textContent = notes.join(" ") || "当前可见曲线没有采集缺口。";
  if (!times.length || !extent) {
    svg.innerHTML = `<text x="${pad}" y="${height / 2}" fill="#8aa0b3" font-size="14">独立库当前没有可画的热力值。不使用模拟数字填补。</text>`;
    tip.hidden = true;
    return;
  }
  const yFor = (value) => pad + (1 - (value - extent.min) / extent.span) * (height - 2 * pad);
  const axis = [
    `<line x1="${pad}" y1="${pad}" x2="${pad}" y2="${height - pad}" stroke="rgba(255,255,255,.18)" />`,
    `<line x1="${pad}" y1="${height - pad}" x2="${width - pad}" y2="${height - pad}" stroke="rgba(255,255,255,.18)" />`,
    `<text x="8" y="${pad + 4}" fill="#8aa0b3" font-size="11">${count(extent.max)}</text>`,
    `<text x="8" y="${height / 2}" fill="#8aa0b3" font-size="11">${count(Math.round((extent.max + extent.min) / 2))}</text>`,
    `<text x="8" y="${height - pad}" fill="#8aa0b3" font-size="11">${count(extent.min)}</text>`,
    ...times.map((time, i) => `<text x="${xs[i].toFixed(1)}" y="${height - 12}" text-anchor="middle" fill="#8aa0b3" font-size="11">${shanghaiClock(time)}</text>`),
  ].join("");
  const paths = series
    .filter((item) => visible.has(item.artistId))
    .map((item) => {
      const d = heatPath(item.values, xs, extent.min, extent.span, height, pad);
      if (!d) return "";
      const widthStroke = item.emphasized ? 3.2 : 1.6;
      const dots = item.values
        .map((value, i) =>
          value == null
            ? ""
            : `<circle cx="${xs[i].toFixed(1)}" cy="${yFor(value).toFixed(1)}" r="${item.emphasized ? 5 : 3.5}" fill="${item.color}" data-artist="${escapeHtml(item.artistId)}" data-index="${i}"></circle>`,
        )
        .join("");
      return `<path d="${d}" fill="none" stroke="${item.color}" stroke-width="${widthStroke}"></path>${dots}`;
    })
    .join("");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = `<rect id="chart-hit" x="0" y="0" width="${width}" height="${height}" fill="transparent"></rect>${axis}${paths}`;
  svg.onmousemove = (event) => showTip(event, svg, tip);
  svg.onmouseleave = () => {
    tip.hidden = true;
  };
}

function showTip(event, svg, tip) {
  const { times, series, xs, visible } = chartState;
  if (!times.length || !xs.length) return;
  const rect = svg.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * chartState.width;
  let nearest = 0;
  let best = Infinity;
  xs.forEach((cx, i) => {
    const dist = Math.abs(cx - x);
    if (dist < best) {
      best = dist;
      nearest = i;
    }
  });
  const time = times[nearest];
  const rows = series
    .filter((item) => visible.has(item.artistId))
    .map((item) => {
      const value = item.values[nearest];
      return `<div>${escapeHtml(item.artist)}《${escapeHtml(item.title)}》 ${value == null ? "未采集到" : count(value)}</div>`;
    })
    .join("");
  tip.innerHTML = `<strong>源站更新 ${shanghai(time)}</strong>${rows}<div class="muted">热力值 · 北京时间</div>`;
  tip.hidden = false;
  const wrap = svg.closest(".chart-wrap") || svg.parentElement;
  const wrapRect = wrap.getBoundingClientRect();
  const tipRect = tip.getBoundingClientRect();
  let left = event.clientX - wrapRect.left + 14;
  let top = event.clientY - wrapRect.top - 12;
  if (left + tipRect.width > wrapRect.width - 8) {
    left = Math.max(8, event.clientX - wrapRect.left - tipRect.width - 14);
  }
  if (top < 8) top = 8;
  if (top + tipRect.height > wrapRect.height - 8) {
    top = Math.max(8, wrapRect.height - tipRect.height - 8);
  }
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function renderChart(snapshots) {
  const rows = Array.isArray(snapshots) ? snapshots : [];
  chartState.times = sourceTimes(rows);
  chartState.series = heatSeries(rows);
  if (!document.getElementById("chart-legend").dataset.ready) {
    renderLegend();
    document.getElementById("chart-legend").dataset.ready = "1";
  }
  drawChart();
}

function allSnapshots(state) {
  const rows = Array.isArray(state.snapshots) ? [...state.snapshots] : [];
  return rows.sort((a, b) => {
    const time = Date.parse(b.sourceDisplayedUpdatedAt) - Date.parse(a.sourceDisplayedUpdatedAt);
    if (time) return time;
    return (a.rank || 999) - (b.rank || 999);
  });
}

function render(state, health) {
  const edition = state.edition || {};
  const collector = state.collector || {};
  const status = collectionStatus(state, Date.now());
  document.getElementById("eyebrow").textContent = [edition.show || "打歌2026·X舞台", edition.zone || "本周热力歌曲", edition.term || ""]
    .filter(Boolean)
    .join(" · ");

  const banner = document.getElementById("auto-banner");
  banner.className = status.enabled && !status.delayed ? "alert ok" : "alert";
  banner.textContent = bannerText(status);

  const songs = latestSongs(state);
  const history = allSnapshots(state);
  document.getElementById("meta").innerHTML = [
    `本页刷新 ${shanghai(new Date().toISOString())}（北京时间）`,
    `源站更新 ${songs[0] ? shanghai(songs[0].sourceDisplayedUpdatedAt) : "未提供"}`,
    `最近入库 ${shanghai(collector.lastSuccessAt || collector.lastCheckAt)}`,
    `快照 ${history.length} 条`,
    state.metricLabel || "热力值",
  ].join(" · ");

  document.getElementById("cards").innerHTML = songs
    .map(
      (song) => `<article class="${cardClass(song.artistId)}">
        <p class="muted">${escapeHtml(song.boardLabel || "本周热力歌曲")} · ${escapeHtml(song.title || "歌曲未核验")}</p>
        <h2>${escapeHtml(song.artist || song.artistId)}</h2>
        <dl class="stats">
          <div><dt>热力值</dt><dd>${count(song.heat ?? song.total)}</dd></div>
          <div><dt>排名</dt><dd>${song.rank == null ? "未采集到" : song.rank}</dd></div>
        </dl>
        <p class="muted">源站 ${shanghai(song.sourceDisplayedUpdatedAt)} · 采集 ${shanghai(song.collectedAt)}</p>
      </article>`,
    )
    .join("");

  renderChart(history);

  const body = document.getElementById("rows");
  if (history.length === 0) {
    body.innerHTML = `<tr><td colspan="6">独立库当前没有本周热力歌曲样本。</td></tr>`;
  } else {
    body.innerHTML = history
      .map(
        (song) => `<tr>
          <td>${song.rank == null ? "未采集到" : song.rank}</td>
          <td>${escapeHtml(song.artist || "")}</td>
          <td>${escapeHtml(song.title || "")}</td>
          <td>${count(song.heat ?? song.total)}</td>
          <td>${shanghai(song.sourceDisplayedUpdatedAt)}</td>
          <td>${shanghai(song.collectedAt)}</td>
        </tr>`,
      )
      .join("");
  }

  const sha = health && health.sha ? ` · 部署 ${health.sha.slice(0, 12)}` : "";
  const cron = health && health.autoCollection && health.autoCollection.cloudflareCron === true ? "Worker cron 已调度" : "Worker cron 未启用";
  document.getElementById("foot").textContent =
    `本站跑在 Cloudflare Workers，自定义域名 heat.alan0828.cloud。不写 votes.alan0828.cloud，不改旧站 DNS/SSO/SuperLIVE。外部采集${status.enabled ? "已启用" : "未启用"} · ${cron}${sha}。`;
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
