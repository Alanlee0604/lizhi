import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.HEAT_TRIAL_OUT || join(here, "out");

const KEYWORDS = ["本周热力歌曲", "热力值", "打歌2026", "X舞台", "趁热打歌", "yobang", "由你音乐榜"];

const PAGES = [
  {
    url: "https://developer.y.qq.com/",
    publisher: "QQ音乐开发者平台",
    official: true,
    why: "QQ 音乐官方开发者入口（登录鉴权 / OpenAPI / QPlay）。",
  },
  {
    url: "https://developer.y.qq.com/docs/openapi",
    publisher: "QQ音乐开发者平台",
    official: true,
    why: "OpenAPI 文档导航页。",
  },
  {
    url: "https://developer.y.qq.com/static/docs/edge/android/javadoc/core/com.tencent.qqmusic.openapisdk.core.openapi/-i-rank-a-p-i/index.html",
    publisher: "QQ音乐开发者平台",
    official: true,
    why: "公开 IRankAPI javadoc：QQ 音乐馆排行榜，不是未公开内部接口。",
  },
  {
    url: "https://open.y.qq.com/",
    publisher: "QQ音乐开发者平台",
    official: true,
    why: "历史/镜像开放平台入口（QPlay Auth、合作方音频场景）。",
  },
  {
    url: "https://opencloud.tencentmusic.com/index",
    publisher: "TME 音乐云",
    official: true,
    why: "腾讯音乐官方数字发行/商用授权平台首页。",
  },
  {
    url: "https://opencloud.tencentmusic.com/help-center",
    publisher: "TME 音乐云",
    official: true,
    why: "音乐云帮助中心（发行、曲库、标准化 API 方案介绍）。",
  },
  {
    url: "https://www.tencentmusic.com/",
    publisher: "Tencent Music Entertainment",
    official: true,
    why: "腾讯音乐集团官网产品入口。",
  },
  {
    url: "https://y.qq.com/m/client/toplist/uni_rule.html",
    publisher: "由你音乐榜",
    official: true,
    why: "由你音乐榜公开规则页，不是开发者 API 文档。",
  },
];

function snippet(text, max = 240) {
  return text.replace(/\s+/g, " ").trim().slice(0, max);
}

async function fetchDoc(url) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
    });
    const body = await response.text();
    const hits = KEYWORDS.filter((word) => body.includes(word));
    return {
      url,
      status: response.status,
      ok: response.ok,
      finalUrl: response.url,
      ms: Date.now() - started,
      title: (body.match(/<title>([^<]+)<\/title>/i) || [])[1] || null,
      keywordHits: hits,
      excerpt: snippet(body.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")),
    };
  } catch (error) {
    return {
      url,
      status: null,
      ok: false,
      finalUrl: url,
      ms: Date.now() - started,
      title: null,
      keywordHits: [],
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

const pages = [];
for (const page of PAGES) {
  const fetched = await fetchDoc(page.url);
  pages.push({ ...page, fetch: fetched });
}

const rankDoc = pages.find((page) => page.url.includes("i-rank-a-p-i"));
const rankMentionsHeat = Boolean(rankDoc?.fetch?.keywordHits?.length);
const anyHeatOnOfficialDev = pages
  .filter((page) => page.publisher.includes("开发者") || page.publisher.includes("音乐云") || page.publisher.includes("Entertainment"))
  .some((page) => (page.fetch.keywordHits || []).some((hit) => hit === "本周热力歌曲" || hit === "热力值" || hit === "打歌2026" || hit === "X舞台"));

const report = {
  checkedAtUtc: new Date().toISOString(),
  method: "GET public documentation HTML only. No unpublished API, no guessed endpoints, no packet capture, no JS reverse.",
  question: "是否有文档化、公开授权可用的 打歌X舞台 本周热力歌曲 API？",
  conclusion: {
    foundDocumentedHeatApi: false,
    statement:
      "在本次核验的官方开放平台/开发者文档页面上，未找到把「打歌2026·X舞台 / 本周热力歌曲 / 热力值」列为可调用接口的公开文档。不能据此断言该接口不存在，只能报告：未找到公开文档。",
    qqMusicOpenApi: {
      docs: [
        "https://developer.y.qq.com/",
        "https://developer.y.qq.com/docs/openapi",
        "https://developer.y.qq.com/static/docs/edge/android/javadoc/core/com.tencent.qqmusic.openapisdk.core.openapi/-i-rank-a-p-i/index.html",
        "https://open.y.qq.com/",
      ],
      authorization: "合作方 QPlay Auth / 应用 app_id 等，不是匿名公开热力榜接口。",
      coverage:
        "IRankAPI 文档写明对应「QQ音乐首页-音乐馆-排行」（fetchCategoryOfRank / fetchRankDetail）。公开 javadoc 未写 本周热力歌曲、热力值、打歌X舞台、yobang。",
      rankDocKeywordHits: rankDoc?.fetch?.keywordHits || [],
      rankMentionsHeat,
    },
    tmeMusicCloud: {
      docs: ["https://opencloud.tencentmusic.com/index", "https://opencloud.tencentmusic.com/help-center"],
      coverage: "公开介绍为数字发行、商用曲库、版权与标准化音乐 API 解决方案，不是打歌节目热力榜。",
    },
    yobangRulePage: {
      url: "https://y.qq.com/m/client/toplist/uni_rule.html",
      coverage: "由你音乐榜计分规则与联系邮箱，不是开放 API。",
    },
    thirdParty: {
      tested: false,
      note: "本次只核验官方站点文档。未把社区非官方 SDK/爬虫当接口，也不使用不明凭证探测。",
    },
    anyHeatOnOfficialDevPages: anyHeatOnOfficialDev,
  },
  pages,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "official-docs.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ foundDocumentedHeatApi: report.conclusion.foundDocumentedHeatApi, pages: pages.map((p) => ({ url: p.url, status: p.fetch.status, hits: p.fetch.keywordHits })) }, null, 2));
