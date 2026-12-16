import {
  GenerationValidationError,
  isCandidateValid,
  isValidCandidateNumbers,
  validateGenerationParams,
  type Candidate,
  type ConstraintKey,
  type DisplayMetric,
  type GenerationParams,
  type GenerationRange,
  type GenerationStrategy,
} from "@inchkit/core";
import type { Db } from "../db/client";
import {
  deletePick,
  listPicksWithResults,
  savePicks,
} from "../db/picks";

function errorResponse(status: number, error: string, message: string) {
  return Response.json({ error, message }, { status });
}

function parseParams(value: unknown): GenerationParams | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const { range, count, strategies, constraints, displayMetrics } = record;

  if (
    typeof range !== "number" ||
    typeof count !== "number" ||
    !Array.isArray(strategies) ||
    !strategies.every((strategy) => typeof strategy === "string") ||
    !Array.isArray(constraints) ||
    !constraints.every((constraint) => typeof constraint === "string") ||
    !Array.isArray(displayMetrics) ||
    !displayMetrics.every((metric) => typeof metric === "string")
  ) {
    return null;
  }

  return {
    range: range as GenerationRange,
    count: count as 3 | 5 | 10,
    strategies: strategies as GenerationStrategy[],
    constraints: constraints as ConstraintKey[],
    displayMetrics: displayMetrics as DisplayMetric[],
  };
}

function isCandidate(value: unknown): value is Candidate {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return (
    Array.isArray(record.reds) &&
    record.reds.every((number) => typeof number === "string") &&
    typeof record.blue === "string" &&
    typeof record.strategy === "string" &&
    typeof record.strategyLabel === "string" &&
    typeof record.explanation === "string" &&
    typeof record.metrics === "object" &&
    record.metrics !== null
  );
}

export function createSavePicksHandler(db: Db) {
  return async (request: Request): Promise<Response> => {
    let payload: unknown;

    try {
      payload = await request.json();
    } catch {
      return errorResponse(422, "invalid_json", "请求体不是合法 JSON");
    }

    if (typeof payload !== "object" || payload === null) {
      return errorResponse(422, "invalid_params", "请求体格式不正确");
    }

    const record = payload as Record<string, unknown>;
    const params = parseParams(record.params);
    const candidates = record.candidates;
    const rawTargetIssue = record.targetIssue;

    if (
      rawTargetIssue !== null &&
      rawTargetIssue !== undefined &&
      (typeof rawTargetIssue !== "string" || !/^\d{7}$/.test(rawTargetIssue))
    ) {
      return errorResponse(422, "invalid_target_issue", "目标期号格式不正确");
    }

    if (!params) {
      return errorResponse(422, "invalid_params", "生成参数格式不正确");
    }

    try {
      validateGenerationParams(params);
    } catch (error) {
      if (error instanceof GenerationValidationError) {
        return errorResponse(422, "invalid_params", error.message);
      }
      return errorResponse(422, "invalid_params", "生成参数格式不正确");
    }

    if (!Array.isArray(candidates) || candidates.length === 0) {
      return errorResponse(422, "invalid_candidate", "没有可保存的号码");
    }

    for (const value of candidates) {
      if (!isCandidate(value)) {
        return errorResponse(422, "invalid_candidate", "候选号码格式不正确");
      }
      if (!isValidCandidateNumbers(value.reds, value.blue)) {
        return errorResponse(422, "invalid_candidate", "候选号码不合法");
      }
      if (!isCandidateValid(value.reds, value.blue, params.constraints)) {
        return errorResponse(422, "invalid_candidate", "候选号码不满足所选规则");
      }
    }

    return Response.json(
      savePicks(
        db,
        candidates,
        params,
        typeof rawTargetIssue === "string" ? rawTargetIssue : null,
      ),
    );
  };
}

export function createListPicksHandler(db: Db) {
  return async (): Promise<Response> => {
    return Response.json({ items: listPicksWithResults(db) });
  };
}

export function createDeletePickHandler(db: Db) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const rawId = url.searchParams.get("id");
    const id = Number(rawId);

    if (!Number.isInteger(id) || id <= 0) {
      return Response.json({ deleted: false });
    }

    return Response.json({ deleted: deletePick(db, id) });
  };
}
