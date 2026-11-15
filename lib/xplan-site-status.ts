export type AutoCollectionStatus = {
  enabled: boolean;
  cadenceMinutes: number | null;
  label: string;
  reason: string | null;
  note: string | null;
  host: string | null;
  cloudflareCron: boolean;
  browserRun: boolean;
  delayed: boolean;
  lagMinutes: number | null;
  staleAfterMinutes: number | null;
  lastSuccessAt: string | null;
};

export function formatShanghai(iso: string | null | undefined): string {
  if (!iso) return "未提供";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function collectionDelay(
  lastSuccessAt: string | null | undefined,
  nowMs: number,
  cadenceMinutes: number | null,
): { delayed: boolean; lagMinutes: number | null; staleAfterMinutes: number | null } {
  const staleAfterMinutes = cadenceMinutes && cadenceMinutes > 0 ? cadenceMinutes * 2 : null;
  if (!lastSuccessAt || !staleAfterMinutes) {
    return { delayed: false, lagMinutes: null, staleAfterMinutes };
  }
  const t = Date.parse(lastSuccessAt);
  if (Number.isNaN(t)) return { delayed: false, lagMinutes: null, staleAfterMinutes };
  const lagMinutes = (nowMs - t) / 60000;
  return { delayed: lagMinutes > staleAfterMinutes, lagMinutes, staleAfterMinutes };
}

export function autoCollectionStatus(state: unknown, nowMs = Date.now()): AutoCollectionStatus {
  const root = state && typeof state === "object" ? (state as Record<string, unknown>) : {};
  const auto = root.autoCollection && typeof root.autoCollection === "object" ? (root.autoCollection as Record<string, unknown>) : {};
  const collector = root.collector && typeof root.collector === "object" ? (root.collector as Record<string, unknown>) : {};
  const enabled = auto.enabled === true || collector.autoEnabled === true;
  const cadence =
    typeof auto.cadenceMinutes === "number"
      ? auto.cadenceMinutes
      : typeof collector.cadenceMinutes === "number"
        ? collector.cadenceMinutes
        : null;
  const reason =
    (typeof auto.reason === "string" && auto.reason) ||
    (typeof collector.note === "string" && collector.note) ||
    null;
  const note = typeof auto.note === "string" && auto.note ? auto.note : enabled && typeof collector.note === "string" ? collector.note : null;
  const host =
    (typeof auto.host === "string" && auto.host) ||
    (typeof collector.host === "string" && collector.host) ||
    null;
  const lastSuccessAt = typeof collector.lastSuccessAt === "string" ? collector.lastSuccessAt : null;
  const delay = collectionDelay(lastSuccessAt, nowMs, enabled ? cadence : null);
  return {
    enabled,
    cadenceMinutes: enabled ? cadence : null,
    label: enabled ? (delay.delayed ? "自动采集已启用，可能延迟" : "自动采集已启用") : "自动采集未启用",
    reason: enabled ? null : reason || "页面只展示已入库样本，不会假装正在每 2 分钟检查。",
    note,
    host: enabled ? host : null,
    cloudflareCron: enabled && auto.cloudflareCron === true,
    browserRun: enabled && auto.browserRun === true,
    delayed: Boolean(enabled && delay.delayed),
    lagMinutes: enabled ? delay.lagMinutes : null,
    staleAfterMinutes: enabled ? delay.staleAfterMinutes : null,
    lastSuccessAt,
  };
}

export function autoCollectionBanner(status: AutoCollectionStatus): string {
  if (!status.enabled) {
    return `自动采集未启用。${status.reason || ""}`;
  }
  const cadence = status.cadenceMinutes ? `约每 ${status.cadenceMinutes} 分钟` : "已配置外部采集节奏";
  const host = status.host === "external-grok-bot" ? "外部 Grok Bot 正常浏览器任务" : status.host || "外部采集任务";
  const last = status.lastSuccessAt
    ? `最近成功入库 ${formatShanghai(status.lastSuccessAt)}（北京时间）`
    : "尚未看到成功入库时间";
  const delay = status.delayed
    ? `距最近入库约 ${Math.round(status.lagMinutes || 0)} 分钟，超过约 ${status.staleAfterMinutes} 分钟阈值，视为可能延迟。`
    : `超过约 ${status.staleAfterMinutes} 分钟没有新入库时视为可能延迟。`;
  return `自动采集已启用（${cadence}，${host}）。${last}。不是 Cloudflare Cron，也未启用 Browser Rendering。本页不能自证该外部任务永远健康。${delay}`;
}
