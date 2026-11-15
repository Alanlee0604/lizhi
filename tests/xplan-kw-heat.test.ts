import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { detectHeatPeriod, parseHeatRows, readPublicBoards, extractHeatZone } from "../lib/chart-boards";
import { buildIngestRecords } from "../lib/ingest";
import { looksLikeRestriction } from "../lib/parse-visible-chart";
import { parseXplanBoardMode } from "../lib/site-config";
import { parseStopAt, shouldStop } from "../lib/stop-at";
import type { ProbeSuccess } from "../lib/types";

const fixture = readFileSync(
  new URL("../fixtures/weekly-heat-visible-2026-11-15.txt", import.meta.url),
  "utf8",
);

describe("weekly heat public DOM", () => {
  it("reads 第9期趁热打歌 and does not treat 第10期福利 as the heat period", () => {
    assert.equal(detectHeatPeriod(fixture), "第9期趁热打歌");
    assert.equal(/第10期福利/.test(fixture) || fixture.includes("第10期\n榜单专属福利"), true);
  });

  it("parses six 热力值 rows and does not ingest 鲜打 票 numbers", () => {
    const zone = extractHeatZone(fixture);
    assert.ok(zone);
    assert.match(zone, /230,793/);
    assert.doesNotMatch(zone, /617,962/);
    const rows = parseHeatRows(zone);
    assert.equal(rows.length, 6);
    assert.equal(rows[0]?.artist, "黄灿灿");
    assert.equal(rows[0]?.heat, 230793);
    assert.equal(rows[1]?.artist, "安崎");
    assert.equal(rows[1]?.heat, 217651);
    assert.equal(rows[5]?.title, "花儿");
    assert.equal(rows[5]?.heat, 95);
  });

  it("isolates weekly-heat songs from 鲜打专区 vote totals", () => {
    const parsed = readPublicBoards(fixture, "weekly-heat");
    assert.equal(parsed.period, "第9期趁热打歌");
    assert.equal(parsed.sourceUpdateText, "更新至17:00");
    assert.equal(parsed.songs.length, 6);
    const huang = parsed.songs.find((song) => song.artistId === "weekly-heat:huangcancan");
    const anqi = parsed.songs.find((song) => song.artistId === "weekly-heat:anqi");
    assert.equal(huang?.totalVotes, 230793);
    assert.equal(anqi?.totalVotes, 217651);
    assert.equal(huang?.rank, 1);
    assert.equal(anqi?.rank, 2);
    assert.ok(parsed.songs.every((song) => song.totalVotes !== 617962 && song.totalVotes !== 560184));
    assert.ok(parsed.songs.every((song) => song.platformMiss === "heat_board_has_no_breakdown"));
  });

  it("requires 本周热力歌曲 + 热力值, not 鲜打票", () => {
    const ok = looksLikeRestriction(fixture, { collectAllChartRows: true, boardMode: "weekly-heat" });
    assert.equal(ok.kind, null);
    const missing = looksLikeRestriction("第9期 鲜打专区 Ice In My Walk 617,962票", {
      collectAllChartRows: true,
      boardMode: "weekly-heat",
    });
    assert.equal(missing.kind, "chart_not_visible");
  });
});

describe("isolated ingest contract", () => {
  it("defaults xplan board mode to weekly-heat", () => {
    assert.equal(parseXplanBoardMode(undefined), "weekly-heat");
    assert.equal(parseXplanBoardMode("xian-da"), "xian-da");
  });

  it("posts heat identity fields and refuses to look like 鲜打票 when LIZHI_SITE=xplan-kw", () => {
    const previous = process.env.LIZHI_SITE;
    process.env.LIZHI_SITE = "xplan-kw";
    const result: ProbeSuccess = {
      ok: true,
      layer: "vercel-function-chromium",
      chartTitle: "打歌2026·X舞台",
      period: "第9期趁热打歌",
      zoneName: "本周热力歌曲",
      sourceUrl: "https://example.invalid",
      finalUrl: "https://example.invalid",
      sourceUpdateText: "更新至17:00",
      collectedAtUtc: "2026-11-15T09:10:00.000Z",
      collectedAtBeijing: "2026/11/15 17:10:00",
      songs: [
        {
          id: "weekly-heat-huangcancan",
          artistId: "weekly-heat:huangcancan",
          artist: "黄灿灿",
          title: "早上坏",
          found: true,
          rank: 1,
          totalVotes: 230793,
          platforms: { aiLizhi: null, kugou: null, qqMusic: null },
          platformMiss: "heat_board_has_no_breakdown",
          board: "weekly-heat",
          period: "第9期趁热打歌",
        },
      ],
      restriction: null,
      screenshotJpegBase64: null,
      notes: [],
      rateLimit: { limit: "1/min", retryAfterSeconds: 60 },
      ingest: null,
    };
    try {
      const records = buildIngestRecords(result);
      assert.equal(records.length, 1);
      assert.equal(records[0]?.metric, "heat");
      assert.equal(records[0]?.heat, 230793);
      assert.equal(records[0]?.period, "第9期趁热打歌");
      assert.equal(records[0]?.board, "weekly-heat");
      assert.match(records[0]?.notes || "", /热力值不是鲜打票/);
    } finally {
      if (previous == null) delete process.env.LIZHI_SITE;
      else process.env.LIZHI_SITE = previous;
    }
  });
});

describe("new cron STOP_AT is optional and must not inherit 11/13", () => {
  it("does not stop when STOP_AT is unset", () => {
    assert.equal(shouldStop(parseStopAt(""), Date.parse("2026-11-15T17:00:00+08:00")), false);
    assert.equal(shouldStop(null, Date.parse("2026-11-15T17:00:00+08:00")), false);
  });

  it("would already be stopped if the old 11/13 STOP_AT were copied", () => {
    const old = parseStopAt("2026-11-13T21:00:00+08:00");
    assert.equal(shouldStop(old, Date.parse("2026-11-15T17:00:00+08:00")), true);
  });
});
