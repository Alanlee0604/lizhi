import {
  CHART_TITLE,
  DEFAULT_INGEST_URL,
  DEFAULT_STATE_URL,
  DETAIL_URLS,
  FINAL_URL,
  PERIOD,
  SOURCE_URL,
  TARGET_SONGS,
  ZONE_NAME,
} from "./targets";
import type { TargetSong } from "./types";

export type LizhiSiteId = "p9" | "xplan-kw";
export type ArchitectureMode = "shared-source" | "isolated-source";
export type XplanBoardId = "xian-da" | "weekly-heat";
export type XplanBoardMode = "pending" | "xian-da" | "weekly-heat" | "both";
export type MetricKind = "votes" | "heat";

export const XPLAN_SOURCE_URL =
  "https://yobang.tencentmusic.com/chart-h5/x-plan?shareFrom=kw&t=usercopy";
export const XPLAN_STORE_ORIGIN = "https://lizhi-xplan-kw-store.alanlee0604.workers.dev";
export const VOTES_INGEST_HOST = "votes.alan0828.cloud";

export const XPLAN_BOARDS: Record<
  XplanBoardId,
  { id: XplanBoardId; label: string; zoneName: string; unit: string }
> = {
  "xian-da": { id: "xian-da", label: "鲜打专区", zoneName: "鲜打专区", unit: "票" },
  "weekly-heat": { id: "weekly-heat", label: "本周热力歌曲", zoneName: "本周热力歌曲", unit: "热力值" },
};

export type SiteConfig = {
  id: LizhiSiteId;
  pageTitle: string;
  pageDescription: string;
  chartTitle: string;
  zoneName: string;
  periodFallback: string | null;
  sourceUrl: string;
  finalUrl: string;
  detailUrls: readonly string[];
  targetSongs: TargetSong[];
  collectAllChartRows: boolean;
  boardMode: XplanBoardMode;
  pendingScope: boolean;
  metric: MetricKind;
  metricLabel: string;
  defaultIngestUrl: string;
  defaultStateUrl: string;
  forbidVotesIngest: boolean;
  allowAnyArtistId: boolean;
  sourceId: string;
  architectureMode: ArchitectureMode;
  architectureNote: string;
  ingestSuccessNote: string;
};

export function getSiteId(raw = process.env.LIZHI_SITE): LizhiSiteId {
  return raw?.trim() === "xplan-kw" ? "xplan-kw" : "p9";
}

export function parseXplanBoardMode(raw = process.env.XPLAN_BOARD): XplanBoardMode {
  const value = raw?.trim();
  if (value === "xian-da" || value === "both" || value === "pending") return value;
  return "weekly-heat";
}

export function boardsForMode(mode: XplanBoardMode): XplanBoardId[] {
  if (mode === "xian-da") return ["xian-da"];
  if (mode === "pending" || mode === "both") return ["xian-da", "weekly-heat"];
  return ["weekly-heat"];
}

export function getSiteConfig(): SiteConfig {
  if (getSiteId() !== "xplan-kw") {
    return {
      id: "p9",
      pageTitle: "安崎 / 黄灿灿 公开榜票仓",
      pageDescription: "打歌2026·X舞台第9期鲜打专区。只读共享 votes.alan0828.cloud 原库历史，不是迁库。",
      chartTitle: CHART_TITLE,
      zoneName: ZONE_NAME,
      periodFallback: PERIOD,
      sourceUrl: SOURCE_URL,
      finalUrl: FINAL_URL,
      detailUrls: DETAIL_URLS,
      targetSongs: TARGET_SONGS,
      collectAllChartRows: false,
      boardMode: "xian-da",
      pendingScope: false,
      metric: "votes",
      metricLabel: "总票",
      defaultIngestUrl: DEFAULT_INGEST_URL,
      defaultStateUrl: DEFAULT_STATE_URL,
      forbidVotesIngest: false,
      allowAnyArtistId: false,
      sourceId: "yobang-x-plan-p9",
      architectureMode: "shared-source",
      architectureNote:
        "只读共享 votes.alan0828.cloud 原数据库，不是复制搬库。折线按 attempts 检查时间（约 2 分钟）；源更新时间另计。旧 API 无 CORS，由本站服务端 GET 代理。",
      ingestSuccessNote: "已把本轮可持久化行 POST 到 votes ingest（201 新样本 / 200 源窗去重）。",
    };
  }

  const boardMode = parseXplanBoardMode();
  return {
    id: "xplan-kw",
    pageTitle: "本周热力歌曲 · 独立观测",
    pageDescription:
      "独立只读站，采集本周热力歌曲公开热力值，不是已揭榜鲜打票数，也不是第10期福利。源时间与采集时间均为 Asia/Shanghai。",
    chartTitle: CHART_TITLE,
    zoneName: XPLAN_BOARDS["weekly-heat"].zoneName,
    periodFallback: null,
    sourceUrl: XPLAN_SOURCE_URL,
    finalUrl: XPLAN_SOURCE_URL,
    detailUrls: [],
    targetSongs: [],
    collectAllChartRows: true,
    boardMode,
    pendingScope: boardMode === "pending",
    metric: "heat",
    metricLabel: "热力值",
    defaultIngestUrl: `${XPLAN_STORE_ORIGIN}/api/ingest`,
    defaultStateUrl: `${XPLAN_STORE_ORIGIN}/api/state`,
    forbidVotesIngest: true,
    allowAnyArtistId: true,
    sourceId: "yobang-x-plan-kw",
    architectureMode: "isolated-source",
    architectureNote:
      "独立 D1 lizhi-xplan-kw，不是 votes.alan0828.cloud / xianda-p9-votes。只采本周热力歌曲热力值，不采鲜打专区票、不点推荐、不用旧详情短链。推荐倒计时和第10期福利时间不是截止时间。期次变化会隔离存储。",
    ingestSuccessNote: "已把本轮热力值 POST 到独立 xplan-kw ingest（201 新样本 / 200 源窗去重）。",
  };
}
