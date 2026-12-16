import { connection } from "next/server";
import { PicksPage } from "@/components/picks/picks-page";
import { getDb } from "@/lib/db/client";
import { listPicksWithResults } from "@/lib/db/picks";
import { getSyncState } from "@/lib/db/repository";
import { getSyncService } from "@/lib/sync/instance";

export default async function Page() {
  await connection();

  const db = getDb();
  const syncResult = await getSyncService().ensureFresh();
  const picks = listPicksWithResults(db);
  const state = getSyncState(db);

  return (
    <PicksPage
      initialPicks={picks}
      lastUpdated={state?.lastSuccessAt ?? null}
      syncError={syncResult.ok ? null : (syncResult.error ?? "同步失败")}
    />
  );
}
