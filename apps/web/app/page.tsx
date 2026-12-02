import { connection } from "next/server";
import { LotteryPage } from "@/components/lottery-page";
import { getDb } from "@/lib/db/client";
import { getAllDrawsAsc, getSyncState } from "@/lib/db/repository";
import { buildInitialPageData } from "@/lib/page-data";
import { getSyncService } from "@/lib/sync/instance";

export default async function Home() {
  await connection();

  const db = getDb();
  const result = await getSyncService().ensureFresh();
  const allDraws = getAllDrawsAsc(db);
  const state = getSyncState(db);
  const data = buildInitialPageData(
    allDraws,
    state?.lastSuccessAt ?? null,
    result.ok ? null : (result.error ?? "同步失败"),
  );

  return (
    <LotteryPage
      initialDraws={data.initialDraws}
      initialStats={data.initialStats}
      lastUpdated={state?.lastSuccessAt ?? null}
      syncError={data.syncError}
      total={allDraws.length}
    />
  );
}
