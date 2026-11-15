import { HistoryDashboard } from "./components/history-dashboard";
import { loadSharedHistory } from "@/lib/history";
import { getSiteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function Page() {
  const site = getSiteConfig();
  const history = await loadSharedHistory();
  if (!history.ok) {
    return (
      <main className="dash">
        <p className="eyebrow">{site.chartTitle} · {site.zoneName}</p>
        <h1>{site.pageTitle}</h1>
        <p className="lede">{site.pageDescription}</p>
        <p className="alert">历史数据暂时读不到：{history.error}。不使用模拟数字填补。</p>
      </main>
    );
  }
  return <HistoryDashboard history={history} />;
}
