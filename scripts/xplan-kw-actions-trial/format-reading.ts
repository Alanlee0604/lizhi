import { KNOWN_PUBLIC_SONGS, readPublicBoards } from "../../lib/chart-boards";
import { looksLikeRestriction } from "../../lib/parse-visible-chart";
import { combineShanghaiClock } from "../../lib/source-time";
import { beijingNow } from "../../lib/time";

export const HEAT_TRIAL_SOURCE_URL =
  "https://yobang.tencentmusic.com/chart-h5/x-plan?shareFrom=kw&t=usercopy";

export type HeatTrialSong = {
  artist: string;
  title: string;
  rank: number | null;
  heat: number | null;
  missing: boolean;
  missingReason: string | null;
};

export type HeatTrialReading = {
  ok: boolean;
  blocked: boolean;
  experiment: "github-actions-hosted-runner-browser-readonly";
  ingest: { attempted: false; reason: string };
  sourceUrl: string;
  finalUrl: string;
  collectedAtUtc: string;
  collectedAtBeijing: string;
  sourceUpdateText: string | null;
  sourceDisplayedUpdatedAt: string | null;
  period: string | null;
  column: string;
  chartTitle: string;
  restriction: { kind: string; message: string } | null;
  songs: HeatTrialSong[];
  notes: string[];
  runner: Record<string, string | null>;
};

function runnerSnapshot(raw: Record<string, string | undefined>): Record<string, string | null> {
  const keys = [
    "GITHUB_ACTIONS",
    "GITHUB_ACTOR",
    "GITHUB_EVENT_NAME",
    "GITHUB_REF",
    "GITHUB_SHA",
    "GITHUB_RUN_ID",
    "GITHUB_RUN_NUMBER",
    "GITHUB_WORKFLOW",
    "RUNNER_NAME",
    "RUNNER_OS",
    "RUNNER_ARCH",
    "RUNNER_ENVIRONMENT",
    "ImageOS",
  ];
  const out: Record<string, string | null> = {};
  for (const key of keys) out[key] = raw[key] || null;
  return out;
}

export function buildHeatTrialReading(input: {
  visibleText: string;
  collectedAt: Date;
  finalUrl: string;
  env?: Record<string, string | undefined>;
}): HeatTrialReading {
  const collected = beijingNow(input.collectedAt);
  const notes = [
    "隔离试验：只读公开页可见 DOM。不入库、不使用 INGEST_TOKEN、不改生产采集。",
    "热力值缺失保持 null，不写成 0。源站时钟按 Asia/Shanghai 与采集时刻拼日期；若源时钟比采集时刻超前超过 5 分钟，记为上海日历前一天。",
  ];
  const restriction = looksLikeRestriction(input.visibleText, {
    collectAllChartRows: true,
    boardMode: "weekly-heat",
  });
  const base = {
    experiment: "github-actions-hosted-runner-browser-readonly" as const,
    ingest: { attempted: false as const, reason: "trial only; production ingest disabled" },
    sourceUrl: HEAT_TRIAL_SOURCE_URL,
    finalUrl: input.finalUrl,
    collectedAtUtc: collected.utc,
    collectedAtBeijing: collected.beijing,
    column: "本周热力歌曲",
    chartTitle: "打歌2026·X舞台",
    runner: runnerSnapshot(input.env || {}),
  };

  if (restriction.kind) {
    notes.push(restriction.message);
    return {
      ...base,
      ok: false,
      blocked: true,
      sourceUpdateText: null,
      sourceDisplayedUpdatedAt: null,
      period: null,
      restriction: { kind: restriction.kind, message: restriction.message },
      songs: [],
      notes,
    };
  }

  const parsed = readPublicBoards(input.visibleText, "weekly-heat");
  const sourceDisplayedUpdatedAt = combineShanghaiClock(parsed.sourceUpdateText, input.collectedAt);
  if (!parsed.sourceUpdateText) notes.push("未见「更新至HH:MM」源站更新时间，不回填。");
  if (!parsed.period) notes.push("未见期次「第N期趁热打歌」，不猜第9期。");
  const byId = new Map(parsed.songs.map((song) => [song.artistId, song]));
  const songs: HeatTrialSong[] = KNOWN_PUBLIC_SONGS.map((known) => {
    const song = byId.get(`weekly-heat:${known.slug}`);
    const heat = song?.totalVotes != null && song.totalVotes > 0 ? song.totalVotes : null;
    const missing = heat == null;
    return {
      artist: known.artist,
      title: known.title,
      rank: song?.rank ?? null,
      heat,
      missing,
      missingReason: missing ? "可见 DOM 未解析到正热力值，保持未采集到，不写成 0。" : null,
    };
  });
  if (songs.some((song) => song.missing)) {
    notes.push("至少一首目标歌曲热力值缺失；已保持 null。");
  }
  return {
    ...base,
    ok: songs.filter((song) => !song.missing).length > 0,
    blocked: false,
    sourceUpdateText: parsed.sourceUpdateText,
    sourceDisplayedUpdatedAt,
    period: parsed.period,
    restriction: null,
    songs,
    notes,
  };
}
