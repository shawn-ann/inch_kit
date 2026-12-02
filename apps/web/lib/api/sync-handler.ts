import type { SyncService } from "../sync/sync";

export function createSyncHandler(sync: SyncService) {
  return async (): Promise<Response> => {
    const result = await sync.ensureFresh(true);
    return Response.json(result, { status: result.ok ? 200 : 502 });
  };
}
