import { connection } from "next/server";
import { PicksPage } from "@/components/picks/picks-page";
import { getDb } from "@/lib/db/client";
import { listPicks } from "@/lib/db/picks";

export default async function Page() {
  await connection();
  const picks = listPicks(getDb());

  return <PicksPage initialPicks={picks} />;
}
