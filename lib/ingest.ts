import { encodeObservationExcerpt } from "./observations";
import { getSiteConfig, VOTES_INGEST_HOST } from "./site-config";
import { combineShanghaiClock, isPositiveInt } from "./source-time";
import type { ArtistId, IngestResult, ProbeSuccess, SongReading } from "./types";

function artistAllowed(artistId: ArtistId): boolean {
  const site = getSiteConfig();
  if (site.allowAnyArtistId) return artistId.length > 0 && artistId.length <= 96;
  return artistId === "anqi" || artistId === "huangcancan";
}

export type IngestArtistRecord = {
  artistId: ArtistId;
  total: number;
  sourceDisplayedUpdatedAt: string;
  rank: number | null;
  collectedAt: string;
  platforms: {
    aiLizhi: number | null;
    kugou: number | null;
    qqMusic: number | null;
  };
  origin: "public_html";
  liveCollector: true;
  observer: "vercel_function_chromium";
  sourceId: string;
  notes: string;
  rawExcerpt: string;
  artist?: string;
  title?: string;
  board?: string | null;
  period?: string | null;
  metric?: "votes" | "heat";
  heat?: number;
};

function platformsFor(song: SongReading): IngestArtistRecord["platforms"] {
  return {
    aiLizhi: isPositiveInt(song.platforms.aiLizhi) ? song.platforms.aiLizhi : null,
    kugou: isPositiveInt(song.platforms.kugou) ? song.platforms.kugou : null,
    qqMusic: isPositiveInt(song.platforms.qqMusic) ? song.platforms.qqMusic : null,
  };
}

export function buildIngestRecords(result: ProbeSuccess): IngestArtistRecord[] {
  const site = getSiteConfig();
  const collectedAt = new Date(result.collectedAtUtc);
  const records: IngestArtistRecord[] = [];
  for (const song of result.songs) {
    if (!song.found) continue;
    if (!artistAllowed(song.artistId)) continue;
    if (!isPositiveInt(song.totalVotes)) continue;
    const sourceDisplayedUpdatedAt = combineShanghaiClock(
      song.sourceUpdateText || result.sourceUpdateText,
      collectedAt,
    );
    if (!sourceDisplayedUpdatedAt) continue;
    const record: IngestArtistRecord = {
      artistId: song.artistId,
      total: song.totalVotes,
      sourceDisplayedUpdatedAt,
      rank: isPositiveInt(song.rank) ? song.rank : null,
      collectedAt: result.collectedAtUtc,
      platforms: platformsFor(song),
      origin: "public_html",
      liveCollector: true,
      observer: "vercel_function_chromium",
      sourceId: song.board ? `${site.sourceId}:${song.board}` : site.sourceId,
      notes: site.metric === "heat"
        ? song.platformMiss
          ? `visible 本周热力歌曲 DOM; 热力值不是鲜打票；分端未采集到：${song.platformMiss}`
          : "visible 本周热力歌曲 DOM; 热力值不是鲜打票；分端仅在详情实有时记录"
        : song.platformMiss
          ? `visible public chart + song-detail DOM; 三端未采集到：${song.platformMiss}；null 不是 0，不断言腾讯未提供`
          : "visible public chart + song-detail DOM; obsj in rawExcerpt is this-round platforms from the public detail page",
      rawExcerpt: encodeObservationExcerpt({
        sourceUpdateText: song.sourceUpdateText || result.sourceUpdateText,
        artist: song.artist,
        title: song.title,
        rank: isPositiveInt(song.rank) ? song.rank : null,
        total: song.totalVotes,
        platforms: platformsFor(song),
        miss: song.platformMiss,
      }),
    };
    if (site.allowAnyArtistId) {
      record.artist = song.artist;
      record.title = song.title;
      record.board = song.board || "weekly-heat";
      record.period = song.period || result.period;
      record.metric = site.metric;
      if (site.metric === "heat") record.heat = song.totalVotes;
    }
    records.push(record);
  }
  return records;
}

async function postOne(
  url: string,
  token: string,
  record: IngestArtistRecord,
): Promise<{ status: number; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(record),
      signal: controller.signal,
    });
    return { status: response.status, body: (await response.text()).slice(0, 1000) };
  } finally {
    clearTimeout(timer);
  }
}

function ingestAccepted(status: number): boolean {
  return status === 200 || status === 201;
}

export async function postIngest(result: ProbeSuccess): Promise<IngestResult> {
  const token = process.env.INGEST_TOKEN;
  if (!token) {
    return {
      attempted: false,
      ok: false,
      skipped: true,
      reason: "INGEST_TOKEN is not set on this deployment.",
      status: null,
      body: null,
    };
  }

  const records = buildIngestRecords(result);
  if (records.length === 0) {
    return {
      attempted: false,
      ok: false,
      skipped: true,
      reason: getSiteConfig().allowAnyArtistId
        ? "no ingestable rows (need positive total and parseable sourceDisplayedUpdatedAt)."
        : "no ingestable rows (need artistId anqi|huangcancan, positive total, parseable sourceDisplayedUpdatedAt).",
      status: null,
      body: null,
    };
  }

  const site = getSiteConfig();
  const url = process.env.INGEST_URL || site.defaultIngestUrl;
  if (site.forbidVotesIngest && url.includes(VOTES_INGEST_HOST)) {
    return {
      attempted: false,
      ok: false,
      skipped: true,
      reason: "isolated xplan-kw must not POST votes.alan0828.cloud",
      status: null,
      body: null,
    };
  }
  const parts: string[] = [];
  let ok = true;
  let lastStatus: number | null = null;
  try {
    for (const record of records) {
      const posted = await postOne(url, token, record);
      lastStatus = posted.status;
      parts.push(`${record.artistId}:${posted.status}:${posted.body}`);
      if (!ingestAccepted(posted.status)) ok = false;
    }
    return {
      attempted: true,
      ok,
      skipped: false,
      reason: ok ? null : "ingest HTTP error",
      status: lastStatus,
      body: parts.join(" | ").slice(0, 2000),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      attempted: true,
      ok: false,
      skipped: false,
      reason: message,
      status: lastStatus,
      body: parts.join(" | ").slice(0, 2000) || null,
    };
  }
}
