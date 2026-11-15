import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  heatPath,
  heatSeries,
  heatValue,
  missingPointNotes,
  sourceGapNotes,
  sourceTimes,
  timeXs,
  visibleExtent,
} from "../lib/heat-chart";

const app = readFileSync(new URL("../cf-worker-xplan-kw-site/public/app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../cf-worker-xplan-kw-site/public/index.html", import.meta.url), "utf8");

function snap(
  artistId: string,
  artist: string,
  title: string,
  heat: number | null,
  sourceDisplayedUpdatedAt: string,
  rank: number,
) {
  return { artistId, artist, title, heat, total: heat, rank, sourceDisplayedUpdatedAt };
}

const windows = [
  snap("weekly-heat:huangcancan", "黄灿灿", "早上坏", 231445, "2026-11-15T17:20:00+08:00", 1),
  snap("weekly-heat:anqi", "安崎", "Ice In My Walk", 217745, "2026-11-15T17:20:00+08:00", 2),
  snap("weekly-heat:caoyang", "曹杨", "如诗一般的形容妳", 18167, "2026-11-15T17:20:00+08:00", 3),
  snap("weekly-heat:chenyanxi-zaoan", "陈妍希/早安", "无法了解的你", 16374, "2026-11-15T17:20:00+08:00", 4),
  snap("weekly-heat:baixiaobai", "白小白", "星空的秘密", 1914, "2026-11-15T17:20:00+08:00", 5),
  snap("weekly-heat:gebilaofan", "隔壁老樊_樊凯杰", "花儿", 95, "2026-11-15T17:20:00+08:00", 6),
  snap("weekly-heat:huangcancan", "黄灿灿", "早上坏", 233057, "2026-11-15T18:10:00+08:00", 1),
  snap("weekly-heat:anqi", "安崎", "Ice In My Walk", 218747, "2026-11-15T18:10:00+08:00", 2),
  snap("weekly-heat:caoyang", "曹杨", "如诗一般的形容妳", 18333, "2026-11-15T18:10:00+08:00", 3),
  snap("weekly-heat:chenyanxi-zaoan", "陈妍希/早安", "无法了解的你", 16419, "2026-11-15T18:10:00+08:00", 4),
  snap("weekly-heat:baixiaobai", "白小白", "星空的秘密", 1927, "2026-11-15T18:10:00+08:00", 5),
  snap("weekly-heat:gebilaofan", "隔壁老樊_樊凯杰", "花儿", 102, "2026-11-15T18:10:00+08:00", 6),
  snap("weekly-heat:huangcancan", "黄灿灿", "早上坏", 233336, "2026-11-15T18:20:00+08:00", 1),
  snap("weekly-heat:anqi", "安崎", "Ice In My Walk", 218965, "2026-11-15T18:20:00+08:00", 2),
  snap("weekly-heat:caoyang", "曹杨", "如诗一般的形容妳", 18354, "2026-11-15T18:20:00+08:00", 3),
  snap("weekly-heat:chenyanxi-zaoan", "陈妍希/早安", "无法了解的你", 16419, "2026-11-15T18:20:00+08:00", 4),
  snap("weekly-heat:baixiaobai", "白小白", "星空的秘密", 1927, "2026-11-15T18:20:00+08:00", 5),
  snap("weekly-heat:gebilaofan", "隔壁老樊_樊凯杰", "花儿", 102, "2026-11-15T18:20:00+08:00", 6),
];

describe("heat history chart", () => {
  it("aligns six songs to source update times and never turns a missing heat into 0", () => {
    assert.equal(heatValue({ artistId: "x", sourceDisplayedUpdatedAt: "t", heat: null, total: null }), null);
    const times = sourceTimes(windows);
    assert.deepEqual(times, [
      "2026-11-15T17:20:00+08:00",
      "2026-11-15T18:10:00+08:00",
      "2026-11-15T18:20:00+08:00",
    ]);
    const series = heatSeries(windows);
    assert.equal(series.length, 6);
    const huang = series.find((item) => item.artistId.endsWith("huangcancan"));
    const fan = series.find((item) => item.artistId.endsWith("gebilaofan"));
    assert.equal(huang?.emphasized, true);
    assert.deepEqual(huang?.values, [231445, 233057, 233336]);
    assert.deepEqual(fan?.values, [95, 102, 102]);
    const gapped = heatSeries([
      ...windows.filter((row) => !(row.artistId.endsWith("anqi") && row.sourceDisplayedUpdatedAt.includes("18:10"))),
    ]);
    const anqi = gapped.find((item) => item.artistId.endsWith(":anqi"));
    assert.deepEqual(anqi?.values, [217745, null, 218965]);
    assert.equal(anqi?.values.includes(0), false);
    const notes = missingPointNotes(gapped, times);
    assert.match(notes.join("\n"), /安崎.*18:10.*未采集到/);
  });

  it("scales X by source time and breaks the SVG path at nulls", () => {
    const times = sourceTimes(windows);
    const xs = timeXs(times, 100, 0);
    assert.ok(xs[1] > 70, "18:10 is much closer to 18:20 than to 17:20 on a time axis");
    assert.ok(xs[2] - xs[1] < xs[1] - xs[0]);
    const path = heatPath([10, null, 30], [0, 50, 100], 10, 20, 40, 0);
    assert.equal(path.includes("M"), true);
    assert.equal(/L0\.0/.test(path), false);
    assert.match(path, /^M0\.0 40\.0M100\.0 0\.0$/);
  });

  it("names the 17:20 to 18:10 source-time gap instead of filling it", () => {
    const notes = sourceGapNotes(sourceTimes(windows), 10);
    assert.match(notes.join("\n"), /间隔约 50 分钟/);
    assert.match(notes.join("\n"), /不把缺口画成 0/);
    const extent = visibleExtent(heatSeries(windows), new Set(["weekly-heat:huangcancan", "weekly-heat:anqi"]));
    assert.ok(extent && extent.min >= 217745);
  });

  it("keeps the public chart on source time, heat, and legend toggles", () => {
    assert.match(html, /热力值历史/);
    assert.match(html, /源站更新时间（北京时间）/);
    assert.match(html, /chart-legend/);
    assert.match(app, /sourceDisplayedUpdatedAt/);
    assert.match(app, /heatPath/);
    assert.match(app, /未采集到/);
    assert.match(app, /drawing = false/);
    assert.doesNotMatch(app, /鲜打专区票仓/);
    assert.match(html, /无三端细分/);
    assert.doesNotMatch(html, /爱荔枝|酷狗音乐|QQ音乐/);
  });
});
