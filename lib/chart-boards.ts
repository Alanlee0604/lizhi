import { parseSourceUpdateText, parseVoteNumber } from "./parse-visible-chart";
import { boardsForMode, XPLAN_BOARDS, type XplanBoardId, type XplanBoardMode } from "./site-config";
import { composeArtistId, songSlug } from "./song-id";
import type { SongReading } from "./types";

export const KNOWN_PUBLIC_SONGS = [
  { slug: "anqi", artist: "安崎", title: "Ice In My Walk", aliases: ["安崎"] },
  { slug: "huangcancan", artist: "黄灿灿", title: "早上坏", aliases: ["黄灿灿", "灿灿"] },
  { slug: "caoyang", artist: "曹杨", title: "如诗一般的形容妳", aliases: ["曹杨"] },
  {
    slug: "chenyanxi-zaoan",
    artist: "陈妍希/早安",
    title: "无法了解的你",
    aliases: ["陈妍希/早安", "陈妍希", "早安"],
  },
  { slug: "baixiaobai", artist: "白小白", title: "星空的秘密", aliases: ["白小白"] },
  {
    slug: "gebilaofan",
    artist: "隔壁老樊_樊凯杰",
    title: "花儿",
    aliases: ["隔壁老樊_樊凯杰", "隔壁老樊", "樊凯杰"],
  },
] as const;

export type ChartBoardReading = {
  board: XplanBoardId;
  label: string;
  zoneText: string | null;
  sourceUpdateText: string | null;
  period: string | null;
  songs: SongReading[];
};

const EMPTY_PLATFORMS = { aiLizhi: null, kugou: null, qqMusic: null } as const;

export function detectHeatPeriod(text: string): string | null {
  const nearHeat = text.slice(
    Math.max(0, text.indexOf("趁热打歌") >= 0 ? text.indexOf("趁热打歌") - 40 : 0),
    text.indexOf("本周热力歌曲") >= 0 ? text.indexOf("本周热力歌曲") + 20 : 200,
  );
  const match =
    nearHeat.match(/第\s*(\d+)\s*期\s*\n\s*趁热打歌/) ||
    text.match(/第\s*(\d+)\s*期\s*\n\s*趁热打歌/) ||
    text.match(/第\s*(\d+)\s*期\s*趁热打歌/);
  if (!match) return null;
  if (match[1] === "10" && /福利|直播预约/.test(nearHeat)) return null;
  return `第${match[1]}期趁热打歌`;
}

export function matchKnownSong(artist: string, title: string): (typeof KNOWN_PUBLIC_SONGS)[number] | null {
  return (
    KNOWN_PUBLIC_SONGS.find(
      (item) =>
        (title.includes(item.title) || item.title.includes(title)) &&
        item.aliases.some((alias) => artist.includes(alias) || alias.includes(artist)),
    ) || null
  );
}

export function parseHeatRows(zoneText: string): Array<{
  rank: number | null;
  title: string;
  artist: string;
  heat: number | null;
  block: string;
}> {
  const rows: Array<{
    rank: number | null;
    title: string;
    artist: string;
    heat: number | null;
    block: string;
  }> = [];
  const re = /(\d+)\s*\n\s*(.+?)\s*\n\s*(.+?)\s*\n\s*([\d,]+)\s*\n\s*热力值/g;
  for (const match of zoneText.matchAll(re)) {
    const title = match[2].trim();
    const artist = match[3].trim();
    if (/推荐倒计时|查看更多|由你积分/.test(title) || /推荐倒计时|查看更多/.test(artist)) continue;
    rows.push({
      rank: Number(match[1]),
      title,
      artist,
      heat: parseVoteNumber(match[4]),
      block: match[0],
    });
  }
  return rows;
}

export function extractHeatZone(visibleText: string): string | null {
  const start = visibleText.indexOf("本周热力歌曲");
  if (start < 0) return null;
  let end = visibleText.length;
  for (const stop of ["第9期\n鲜打专区", "鲜打专区", "由你积分", "做任务", "榜单专属福利"]) {
    const index = visibleText.indexOf(stop, start + "本周热力歌曲".length);
    if (index >= 0) end = Math.min(end, index);
  }
  const slice = visibleText.slice(start, end);
  return slice.includes("热力值") ? slice : null;
}

function toHeatSongs(rows: ReturnType<typeof parseHeatRows>, period: string | null): SongReading[] {
  return rows.map((row) => {
    const known = matchKnownSong(row.artist, row.title);
    const slug = known?.slug || songSlug(row.artist, row.title);
    const heatOk = row.heat != null && row.heat > 0;
    return {
      id: `weekly-heat-${slug}`,
      artistId: composeArtistId("weekly-heat", slug),
      artist: known?.artist || row.artist,
      title: known?.title || row.title,
      found: heatOk,
      rank: row.rank,
      totalVotes: heatOk ? row.heat : null,
      platforms: { ...EMPTY_PLATFORMS },
      platformMiss: "heat_board_has_no_breakdown",
      board: "weekly-heat",
      boardLabel: "本周热力歌曲",
      period,
    };
  });
}

export function readWeeklyHeatBoard(visibleText: string): ChartBoardReading {
  const zoneText = extractHeatZone(visibleText);
  const period = detectHeatPeriod(visibleText);
  const sourceUpdateText = zoneText ? parseSourceUpdateText(zoneText) : parseSourceUpdateText(visibleText);
  const songs = zoneText ? toHeatSongs(parseHeatRows(zoneText), period) : [];
  return {
    board: "weekly-heat",
    label: XPLAN_BOARDS["weekly-heat"].label,
    zoneText,
    sourceUpdateText,
    period,
    songs,
  };
}

export function readPublicBoards(
  visibleText: string,
  mode: XplanBoardMode = "weekly-heat",
): {
  period: string | null;
  boards: ChartBoardReading[];
  songs: SongReading[];
  sourceUpdateText: string | null;
} {
  const wanted = boardsForMode(mode);
  const boards: ChartBoardReading[] = [];
  if (wanted.includes("weekly-heat")) boards.push(readWeeklyHeatBoard(visibleText));
  const songs = boards.flatMap((item) => item.songs);
  return {
    period: boards.find((item) => item.period)?.period || detectHeatPeriod(visibleText),
    boards,
    songs,
    sourceUpdateText: boards.find((item) => item.sourceUpdateText)?.sourceUpdateText || parseSourceUpdateText(visibleText),
  };
}

export function publicHeatChartIsVisible(visibleText: string): boolean {
  return visibleText.includes("本周热力歌曲") && visibleText.includes("热力值");
}

export { type XplanBoardId };
