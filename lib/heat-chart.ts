export type HeatSnapshot = {
  artistId: string;
  artist?: string | null;
  title?: string | null;
  heat?: number | null;
  total?: number | null;
  rank?: number | null;
  sourceDisplayedUpdatedAt: string;
};

export type HeatSeries = {
  artistId: string;
  artist: string;
  title: string;
  rank: number | null;
  emphasized: boolean;
  color: string;
  values: Array<number | null>;
};

export const HEAT_COLORS: Record<string, string> = {
  "weekly-heat:huangcancan": "#f9a8d4",
  "weekly-heat:anqi": "#7dd3fc",
  "weekly-heat:caoyang": "#fde68a",
  "weekly-heat:chenyanxi-zaoan": "#86efac",
  "weekly-heat:baixiaobai": "#c4b5fd",
  "weekly-heat:gebilaofan": "#fdba74",
};

export function heatValue(snap: HeatSnapshot | null | undefined): number | null {
  if (!snap) return null;
  const n = snap.heat ?? snap.total;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

export function isEmphasized(artistId: string): boolean {
  return /huangcancan/.test(artistId) || /(^|:)anqi$/.test(artistId);
}

export function shanghaiClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function sourceTimes(snapshots: HeatSnapshot[]): string[] {
  const times = [...new Set(snapshots.map((snap) => snap.sourceDisplayedUpdatedAt).filter(Boolean))];
  return times.sort((a, b) => Date.parse(a) - Date.parse(b));
}

export function heatSeries(snapshots: HeatSnapshot[]): HeatSeries[] {
  const times = sourceTimes(snapshots);
  const byId = new Map<string, HeatSnapshot[]>();
  for (const snap of snapshots) {
    const rows = byId.get(snap.artistId) || [];
    rows.push(snap);
    byId.set(snap.artistId, rows);
  }
  const series = [...byId.entries()].map(([artistId, rows]) => {
    const latest = [...rows].sort(
      (a, b) => Date.parse(b.sourceDisplayedUpdatedAt) - Date.parse(a.sourceDisplayedUpdatedAt),
    )[0];
    const atTime = new Map(rows.map((row) => [row.sourceDisplayedUpdatedAt, row]));
    return {
      artistId,
      artist: latest.artist || artistId,
      title: latest.title || "",
      rank: latest.rank ?? null,
      emphasized: isEmphasized(artistId),
      color: HEAT_COLORS[artistId] || "#94a3b8",
      values: times.map((time) => heatValue(atTime.get(time))),
    };
  });
  series.sort((a, b) => {
    if (a.emphasized !== b.emphasized) return a.emphasized ? -1 : 1;
    return (a.rank || 999) - (b.rank || 999);
  });
  return series;
}

export function timeXs(times: string[], width: number, pad: number): number[] {
  const ms = times.map((time) => Date.parse(time));
  const min = ms[0] ?? 0;
  const max = ms[ms.length - 1] ?? min;
  const span = Math.max(1, max - min);
  return ms.map((t) => pad + ((t - min) / span) * (width - 2 * pad));
}

export function heatPath(
  values: Array<number | null>,
  xs: number[],
  min: number,
  span: number,
  height: number,
  pad: number,
): string {
  let d = "";
  let drawing = false;
  values.forEach((value, i) => {
    if (value == null) {
      drawing = false;
      return;
    }
    const y = pad + (1 - (value - min) / span) * (height - 2 * pad);
    d += `${drawing ? " L" : "M"}${xs[i].toFixed(1)} ${y.toFixed(1)}`;
    drawing = true;
  });
  return d;
}

export function visibleExtent(
  series: HeatSeries[],
  visibleIds: Set<string>,
): { min: number; max: number; span: number } | null {
  const vals = series
    .filter((item) => visibleIds.has(item.artistId))
    .flatMap((item) => item.values.filter((value): value is number => value != null));
  if (!vals.length) return null;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return { min, max, span: Math.max(1, max - min) };
}

export function sourceGapNotes(times: string[], cadenceMinutes = 10): string[] {
  const notes: string[] = [];
  const thresholdMs = cadenceMinutes * 1.5 * 60 * 1000;
  for (let i = 1; i < times.length; i++) {
    const gap = Date.parse(times[i]) - Date.parse(times[i - 1]);
    if (gap > thresholdMs) {
      const minutes = Math.round(gap / 60000);
      notes.push(
        `源站 ${shanghaiClock(times[i - 1])} 与 ${shanghaiClock(times[i])} 间隔约 ${minutes} 分钟，大于采集节奏；连线只连接两端已入库热力值，不表示期间有观测，也不把缺口画成 0。`,
      );
    }
  }
  return notes;
}

export function missingPointNotes(series: HeatSeries[], times: string[]): string[] {
  const notes: string[] = [];
  for (const item of series) {
    item.values.forEach((value, i) => {
      if (value == null) {
        notes.push(`${item.artist}《${item.title}》在源站 ${shanghaiClock(times[i])} 未采集到，保持缺口，不画 0。`);
      }
    });
  }
  return notes;
}

export function defaultVisibleIds(series: HeatSeries[]): string[] {
  return series.map((item) => item.artistId);
}
