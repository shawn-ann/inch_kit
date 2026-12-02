import { getDb } from "../db/client";
import { createSyncService, type SyncService } from "./sync";

let service: SyncService | null = null;

export function getSyncService(): SyncService {
  service ??= createSyncService({ db: getDb() });
  return service;
}
