import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { autoCollectionStatus } from "../lib/xplan-site-status";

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

  it("only reports enabled when autoCollection.enabled is true", () => {
    const status = autoCollectionStatus({
      autoCollection: { enabled: true, cadenceMinutes: 2 },
      collector: { autoEnabled: true, cadenceMinutes: 2 },
    });
    assert.equal(status.enabled, true);
    assert.equal(status.label, "自动采集已启用");
    assert.equal(status.cadenceMinutes, 2);
  });

  it("keeps the public page and store honest about heat, not 鲜打票", () => {
    assert.match(html, /本周热力歌曲/);
    assert.match(html, /热力值/);
    assert.doesNotMatch(html, /鲜打专区票仓/);
    assert.match(app, /自动采集未启用/);
    assert.match(store, /autoCollection/);
    assert.match(store, /enabled: false/);
    assert.match(worker, /lizhi-xplan-kw-store/);
    assert.match(worker, /env\.STORE/);
    assert.match(worker, /const FILES =/);
    assert.doesNotMatch(worker, /https:\/\/votes\.alan0828\.cloud/);
  });
});
