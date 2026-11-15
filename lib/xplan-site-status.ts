export type AutoCollectionStatus = {
  enabled: boolean;
  cadenceMinutes: number | null;
  label: string;
  reason: string | null;
};

export function autoCollectionStatus(state: unknown): AutoCollectionStatus {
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
  return {
    enabled,
    cadenceMinutes: enabled ? cadence : null,
    label: enabled ? "自动采集已启用" : "自动采集未启用",
    reason: enabled ? null : reason || "页面只展示已入库样本，不会假装正在每 2 分钟检查。",
  };
}
