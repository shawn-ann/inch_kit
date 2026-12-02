import {
  BLUE_MAX,
  BLUE_MIN,
  RED_COUNT,
  RED_MAX,
  RED_MIN,
  formatNumber,
} from "./constants";
import type { Draw, OfficialDrawRecord } from "./types";

export class DrawValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DrawValidationError";
  }
}

function invalid(issue: string, reason: string): never {
  throw new DrawValidationError(`Invalid draw ${issue || "<unknown>"}: ${reason}`);
}

function normalizeBall(raw: string, min: number, max: number): string | null {
  const trimmed = raw.trim();
  if (!/^\d{1,2}$/.test(trimmed)) {
    return null;
  }

  const value = Number(trimmed);
  if (value < min || value > max) {
    return null;
  }

  return formatNumber(value);
}

function parseDate(raw: string, issue: string): string {
  const date = raw.split("(")[0]?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    invalid(issue, `invalid date "${raw}"`);
  }

  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    invalid(issue, `invalid date "${raw}"`);
  }

  return date;
}

export function parseDrawRecord(record: OfficialDrawRecord): Draw {
  const issue = record.code.trim();
  if (!/^\d{7}$/.test(issue)) {
    invalid(issue, "issue must be 7 digits");
  }

  const drawDate = parseDate(record.date, issue);

  const rawReds = record.red.split(",");
  if (rawReds.length !== RED_COUNT) {
    invalid(issue, `expected ${RED_COUNT} red balls, got ${rawReds.length}`);
  }

  const reds = rawReds.map((raw) => {
    const ball = normalizeBall(raw, RED_MIN, RED_MAX);
    if (ball === null) {
      invalid(issue, `invalid red ball "${raw}"`);
    }
    return ball;
  });

  if (new Set(reds).size !== reds.length) {
    invalid(issue, "red balls must not repeat");
  }

  const blue = normalizeBall(record.blue, BLUE_MIN, BLUE_MAX);
  if (blue === null) {
    invalid(issue, `invalid blue ball "${record.blue}"`);
  }

  return {
    issue,
    drawDate,
    reds: reds.sort((a, b) => Number(a) - Number(b)),
    blue,
  };
}

export function normalizeDraws(records: OfficialDrawRecord[]): Draw[] {
  const byIssue = new Map<string, Draw>();

  for (const record of records) {
    const draw = parseDrawRecord(record);
    byIssue.set(draw.issue, draw);
  }

  return [...byIssue.values()].sort((a, b) => a.issue.localeCompare(b.issue));
}
