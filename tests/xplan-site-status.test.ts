import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { autoCollectionBanner, autoCollectionStatus } from "../lib/xplan-site-status";

const html = readFileSync(new URL("../cf-worker-xplan-kw-site/public/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../cf-worker-xplan-kw-site/public/app.js", import.meta.url), "utf8");
const worker = readFileSync(new URL("../cf-worker-xplan-kw-site/src/index.js", import.meta.url), "utf8");
const store = readFileSync(new URL("../cf-worker-xplan-kw-store/src/index.js", import.meta.url), "utf8");

describe("Cloudflare site collection status", () => {
  it("does not claim auto collection is on when cadence is only a wish", () => {
    const status = autoCollectionStatus({
      collector: { cadenceMinutes: 2, autoEnabled: false, note: "自动采集未启用。" },
      autoCollection: { enabled: false, reason: "没有常驻 Chromium 采集主机。" },
    });
    assert.equal(status.enabled, false);
    assert.equal(status.label, "自动采集未启用");
    assert.equal(status.cadenceMinutes, null);
    assert.match(status.reason || "", /没有常驻 Chromium/);
  });

  it("reports the external 10-minute Grok Bot without claiming Cloudflare cron", () => {
    const lastSuccessAt = "2026-11-15T18:31:34+08:00";
    const now = Date.parse("2026-11-15T18:34:00+08:00");
    const status = autoCollectionStatus(
      {
        autoCollection: {
          enabled: true,
          cadenceMinutes: 10,
          host: "external-grok-bot",
          cloudflareCron: false,
          browserRun: false,
          note: "外部 Grok Bot 约每 10 分钟采集。",
        },
        collector: { autoEnabled: true, cadenceMinutes: 10, lastSuccessAt, host: "external-grok-bot" },
      },
      now,
    );
    assert.equal(status.enabled, true);
    assert.equal(status.cadenceMinutes, 10);
    assert.equal(status.cloudflareCron, false);
    assert.equal(status.browserRun, false);
    assert.equal(status.delayed, false);
    assert.equal(status.label, "自动采集已启用");
    const banner = autoCollectionBanner(status);
    assert.match(banner, /约每 10 分钟/);
    assert.match(banner, /外部 Grok Bot/);
    assert.match(banner, /不是 Cloudflare Cron/);
    assert.match(banner, /Browser Rendering/);
    assert.match(banner, /不能自证/);
    const stale = autoCollectionStatus(
      {
        autoCollection: { enabled: true, cadenceMinutes: 10, host: "external-grok-bot", cloudflareCron: false, browserRun: false },
        collector: { autoEnabled: true, cadenceMinutes: 10, lastSuccessAt },
      },
      Date.parse("2026-11-15T19:00:00+08:00"),
    );
    assert.equal(stale.delayed, true);
    assert.match(autoCollectionBanner(stale), /可能延迟/);
  });

  it("keeps the public page and store honest about heat, not 鲜打票", () => {
    assert.match(html, /本周热力歌曲/);
    assert.match(html, /热力值/);
    assert.doesNotMatch(html, /鲜打专区票仓/);
    assert.match(app, /外部 Grok Bot/);
    assert.match(app, /不是 Cloudflare Cron/);
    assert.match(store, /autoCollection/);
    assert.match(store, /enabled: true/);
    assert.match(store, /cadenceMinutes: 10/);
    assert.match(store, /cloudflareCron: false/);
    assert.match(store, /browserRun: false/);
    assert.match(store, /external-grok-bot/);
    assert.doesNotMatch(store, /enabled: false/);
    assert.match(worker, /lizhi-xplan-kw-store/);
    assert.match(worker, /env\.STORE/);
    assert.match(worker, /const FILES =/);
    assert.match(worker, /host: "external-grok-bot"/);
    assert.doesNotMatch(worker, /https:\/\/votes\.alan0828\.cloud/);
    assert.doesNotMatch(worker, /autoCollection: false/);
  });
});
