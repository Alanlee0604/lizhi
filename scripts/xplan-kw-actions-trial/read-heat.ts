import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { buildHeatTrialReading, HEAT_TRIAL_SOURCE_URL } from "./format-reading";

const here = dirname(fileURLToPath(import.meta.url));

function outDir(): string {
  return process.env.HEAT_TRIAL_OUT || join(here, "out");
}

function logLines(lines: string[]): string {
  return lines.map((line) => `[${new Date().toISOString()}] ${line}`).join("\n") + "\n";
}

async function main(): Promise<number> {
  const dir = outDir();
  mkdirSync(dir, { recursive: true });
  const diagnose: string[] = [];
  const fail = (code: number, message: string): number => {
    diagnose.push(message);
    writeFileSync(join(dir, "diagnose.log"), logLines(diagnose), "utf8");
    console.error(message);
    return code;
  };

  if (process.env.GITHUB_ACTIONS !== "true") {
    return fail(3, "拒绝在非 GitHub Actions 环境运行。CloudAgent VM 试跑不能冒充 hosted runner。");
  }
  diagnose.push(`GITHUB_ACTIONS=${process.env.GITHUB_ACTIONS}`);
  diagnose.push(`RUNNER_NAME=${process.env.RUNNER_NAME || ""}`);
  diagnose.push(`RUNNER_ENVIRONMENT=${process.env.RUNNER_ENVIRONMENT || ""}`);
  diagnose.push(`RUNNER_OS=${process.env.RUNNER_OS || ""}`);
  diagnose.push(`GITHUB_RUN_ID=${process.env.GITHUB_RUN_ID || ""}`);
  diagnose.push(`GITHUB_REF=${process.env.GITHUB_REF || ""}`);
  diagnose.push(`event=${process.env.GITHUB_EVENT_NAME || ""}`);
  diagnose.push(`source=${HEAT_TRIAL_SOURCE_URL}`);
  diagnose.push("browser=playwright-chromium headless; no stealth; no unpublished API; no ingest.");

  const collectedAt = new Date();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  let finalUrl = HEAT_TRIAL_SOURCE_URL;
  let visibleText = "";
  try {
    const response = await page.goto(HEAT_TRIAL_SOURCE_URL, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    diagnose.push(`goto status=${response?.status() ?? "none"} url=${page.url()}`);
    finalUrl = page.url();
    try {
      await page.waitForFunction(
        () => {
          const text = document.body?.innerText || "";
          return (
            text.includes("热力值") ||
            text.includes("人机验证") ||
            text.includes("安全验证码") ||
            text.includes("滑动验证") ||
            text.includes("请登录") ||
            text.includes("访问过于频繁") ||
            text.includes("风控")
          );
        },
        { timeout: 60000 },
      );
      diagnose.push("waitForFunction: 热力值 rows or restriction text appeared");
    } catch (error) {
      diagnose.push(`waitForFunction timeout waiting for 热力值: ${error instanceof Error ? error.message : String(error)}`);
    }
    visibleText = (await page.locator("body").innerText()) || "";
    await page.screenshot({ path: join(dir, "screenshot.png"), fullPage: true });
    diagnose.push(`visibleTextChars=${visibleText.length}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    diagnose.push(`browser error: ${message}`);
    try {
      await page.screenshot({ path: join(dir, "screenshot.png"), fullPage: true });
    } catch {
      diagnose.push("screenshot after error failed");
    }
    writeFileSync(join(dir, "visible.txt"), visibleText, "utf8");
    writeFileSync(
      join(dir, "reading.json"),
      JSON.stringify(
        {
          ok: false,
          blocked: true,
          restriction: { kind: "other", message },
          collectedAtUtc: collectedAt.toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    );
    await browser.close();
    writeFileSync(join(dir, "diagnose.log"), logLines(diagnose), "utf8");
    console.error(message);
    return 1;
  }
  await browser.close();

  writeFileSync(join(dir, "visible.txt"), visibleText, "utf8");
  const reading = buildHeatTrialReading({
    visibleText,
    collectedAt,
    finalUrl,
    env: process.env,
  });
  writeFileSync(join(dir, "reading.json"), `${JSON.stringify(reading, null, 2)}\n`, "utf8");
  diagnose.push(`ok=${reading.ok} blocked=${reading.blocked} period=${reading.period || ""}`);
  diagnose.push(`sourceUpdateText=${reading.sourceUpdateText || ""} sourceDisplayedUpdatedAt=${reading.sourceDisplayedUpdatedAt || ""}`);
  for (const song of reading.songs) {
    diagnose.push(
      `${song.rank ?? "?"} ${song.artist}《${song.title}》 heat=${song.heat ?? "未采集到"}`,
    );
  }
  writeFileSync(join(dir, "diagnose.log"), logLines(diagnose), "utf8");
  console.log(JSON.stringify({ ok: reading.ok, blocked: reading.blocked, period: reading.period, songs: reading.songs }, null, 2));
  if (reading.blocked) return 2;
  if (!reading.ok) return 2;
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
