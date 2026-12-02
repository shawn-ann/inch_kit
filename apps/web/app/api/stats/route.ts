import { createStatsHandler } from "@/lib/api/stats-handler";
import { getDb } from "@/lib/db/client";

export async function GET(request: Request): Promise<Response> {
  return createStatsHandler(getDb())(request);
}
