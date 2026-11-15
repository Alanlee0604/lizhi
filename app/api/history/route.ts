import { loadSharedHistory } from "@/lib/history";
import { getSiteConfig } from "@/lib/site-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const site = getSiteConfig();
  const history = await loadSharedHistory();
  if (!history.ok) {
    return Response.json(
      {
        ok: false,
        architecture: {
          mode: site.architectureMode,
          migrated: false,
          source: site.defaultStateUrl,
          corsBrowserDirect: false,
        },
        error: history.error,
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(history, { headers: { "Cache-Control": "no-store" } });
}
