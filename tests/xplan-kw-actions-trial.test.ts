import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { buildHeatTrialReading } from "../scripts/xplan-kw-actions-trial/format-reading";
import { combineShanghaiClock } from "../lib/source-time";

const fixture = readFileSync(new URL("../fixtures/weekly-heat-visible-2026-11-15.txt", import.meta.url), "utf8");

describe("xplan-kw Actions trial reading", () => {
  it("formats six heat rows from visible DOM without turning misses into 0", () => {
    const reading = buildHeatTrialReading({
      visibleText: fixture,
      collectedAt: new Date("2026-11-15T09:10:00.000Z"),
      finalUrl: "https://yobang.tencentmusic.com/chart-h5/x-plan?shareFrom=kw&t=usercopy",
      env: { GITHUB_ACTIONS: "true", GITHUB_RUN_ID: "1" },
    });
    assert.equal(reading.blocked, false);
    assert.equal(reading.period, "第9期趁热打歌");
    assert.equal(reading.column, "本周热力歌曲");
    assert.equal(reading.sourceUpdateText, "更新至17:00");
    assert.equal(reading.sourceDisplayedUpdatedAt, "2026-11-15T17:00:00+08:00");
    assert.equal(reading.ingest.attempted, false);
    assert.equal(reading.songs.length, 6);
    const huang = reading.songs.find((song) => song.artist === "黄灿灿");
    const anqi = reading.songs.find((song) => song.artist === "安崎");
    assert.equal(huang?.heat, 230793);
    assert.equal(huang?.rank, 1);
    assert.equal(anqi?.heat, 217651);
    assert.equal(anqi?.rank, 2);
    assert.equal(reading.songs.every((song) => song.heat !== 0 || song.missing), true);
    assert.equal(reading.songs.every((song) => song.heat !== 617962 && song.heat !== 560184), true);
  });

  it("stops on captcha copy without inventing heat", () => {
    const reading = buildHeatTrialReading({
      visibleText: "安全验证码 请完成人机验证",
      collectedAt: new Date("2026-11-15T09:10:00.000Z"),
      finalUrl: "https://yobang.tencentmusic.com/chart-h5/x-plan?shareFrom=kw&t=usercopy",
    });
    assert.equal(reading.blocked, true);
    assert.equal(reading.restriction?.kind, "captcha");
    assert.equal(reading.songs.length, 0);
  });

  it("rolls the Shanghai calendar day back when the source clock is still yesterday", () => {
    assert.equal(
      combineShanghaiClock("更新至23:50", new Date("2026-11-16T00:10:00+08:00")),
      "2026-11-15T23:50:00+08:00",
    );
  });
});
