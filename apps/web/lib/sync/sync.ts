import type { Draw } from "@inchkit/core";
import type { Db } from "../db/client";
import {
  countDraws,
  getLatestDraws,
  getSyncState,
  saveSyncState,
  upsertDraws,
} from "../db/repository";
import { fetchDrawPage, type Fetcher } from "./source";

const SYNC_KEY = "ssq";
const FULL_PAGE_SIZE = 3000;
const LATEST_PAGE_SIZE = 30;
const MAX_PAGES = 100;
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const RETRY_DELAYS = [2_000, 5_000] as const;

export type SyncResult = {
  ok: boolean;
  latestIssue: string | null;
  added: number;
  updated: number;
  error?: string;
};

export type SyncService = {
  ensureFresh(force?: boolean): Promise<SyncResult>;
};

type SyncOptions = {
  db: Db;
  fetcher?: Fetcher;
  now?: () => number;
  ttlMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSyncService({
  db,
  fetcher = fetch,
  now = Date.now,
  ttlMs = DEFAULT_TTL_MS,
  sleep = defaultSleep,
}: SyncOptions): SyncService {
  let inFlight: Promise<SyncResult> | null = null;

  async function fetchWithRetry(
    pageNo: number,
    pageSize: number,
  ): Promise<Awaited<ReturnType<typeof fetchDrawPage>>> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt += 1) {
      try {
        return await fetchDrawPage(pageNo, pageSize, fetcher);
      } catch (error) {
        lastError = error;
        const delay = RETRY_DELAYS[attempt];
        if (delay !== undefined) {
          await sleep(delay);
        }
      }
    }

    throw lastError;
  }

  async function performSync(force: boolean): Promise<SyncResult> {
    const state = getSyncState(db, SYNC_KEY);
    const attemptedAt = now();

    if (
      !force &&
      state?.lastSuccessAt != null &&
      attemptedAt - state.lastSuccessAt < ttlMs
    ) {
      return {
        ok: true,
        latestIssue: state.latestIssue,
        added: 0,
        updated: 0,
      };
    }

    let added = 0;
    let updated = 0;

    try {
      const existingCount = countDraws(db);

      if (existingCount === 0) {
        const collected = new Map<string, Draw>();
        let pageNo = 1;
        let total = Number.POSITIVE_INFINITY;
        let seen = 0;

        while (seen < total && pageNo <= MAX_PAGES) {
          const page = await fetchWithRetry(pageNo, FULL_PAGE_SIZE);
          total = page.total;
          seen += page.draws.length;

          for (const draw of page.draws) {
            collected.set(draw.issue, draw);
          }

          pageNo += 1;
        }

        if (seen < total) {
          throw new Error("官网分页超过上限，未完成全量同步");
        }

        const counts = upsertDraws(db, [...collected.values()], attemptedAt);
        added += counts.added;
        updated += counts.updated;
      } else {
        const localLatest = getLatestDraws(db, 1)[0]?.issue ?? null;
        let pageNo = 1;

        while (pageNo <= MAX_PAGES) {
          const page = await fetchWithRetry(pageNo, LATEST_PAGE_SIZE);
          const counts = upsertDraws(db, page.draws, attemptedAt);
          added += counts.added;
          updated += counts.updated;

          const oldest = page.draws[0]?.issue;
          if (!localLatest || !oldest || oldest <= localLatest) {
            break;
          }

          pageNo += 1;
        }
      }

      const totalDraws = countDraws(db);
      const latestIssue = getLatestDraws(db, 1)[0]?.issue ?? null;

      saveSyncState(db, {
        key: SYNC_KEY,
        lastAttemptAt: attemptedAt,
        lastSuccessAt: attemptedAt,
        latestIssue,
        totalDraws,
      });

      return { ok: true, latestIssue, added, updated };
    } catch (error) {
      const cachedLatest = getLatestDraws(db, 1)[0]?.issue ?? null;

      saveSyncState(db, {
        key: SYNC_KEY,
        lastAttemptAt: attemptedAt,
        lastSuccessAt: state?.lastSuccessAt ?? null,
        latestIssue: state?.latestIssue ?? cachedLatest,
        totalDraws: countDraws(db),
      });

      return {
        ok: false,
        latestIssue: state?.latestIssue ?? cachedLatest,
        added,
        updated,
        error: errorMessage(error),
      };
    }
  }

  return {
    ensureFresh(force = false): Promise<SyncResult> {
      if (inFlight) {
        return inFlight;
      }

      const pending = performSync(force);
      inFlight = pending;
      void pending.finally(() => {
        if (inFlight === pending) {
          inFlight = null;
        }
      });

      return pending;
    },
  };
}
