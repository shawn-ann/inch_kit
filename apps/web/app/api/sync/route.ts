import { createSyncHandler } from "@/lib/api/sync-handler";
import { getSyncService } from "@/lib/sync/instance";

export async function POST(): Promise<Response> {
  return createSyncHandler(getSyncService())();
}
