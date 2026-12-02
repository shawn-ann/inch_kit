import { randomInt } from "node:crypto";
import {
  GenerationImpossibleError,
  GenerationValidationError,
  generateCandidates,
  getNextIssue,
  validateGenerationParams,
  type ConstraintKey,
  type DisplayMetric,
  type GenerationParams,
  type GenerationRange,
  type GenerationStrategy,
} from "@inchkit/core";
import type { Db } from "../db/client";
import { getAllDrawsAsc } from "../db/repository";

type GenerateHandlerOptions = {
  db: Db;
  generate?: typeof generateCandidates;
  nextSeed?: () => number;
  now?: () => Date;
};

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

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createGenerateHandler({
  db,
  generate = generateCandidates,
  nextSeed = () => randomInt(0, 0x100000000),
  now = () => new Date(),
}: GenerateHandlerOptions) {
  return async (request: Request): Promise<Response> => {
    let payload: unknown;

    try {
      payload = await request.json();
    } catch {
      return errorResponse(422, "invalid_json", "请求体不是合法 JSON");
    }

    const params = parseParams(payload);
    if (!params) {
      return errorResponse(422, "invalid_params", "生成参数格式不正确");
    }

    try {
      validateGenerationParams(params);
    } catch (error) {
      if (error instanceof GenerationValidationError) {
        return errorResponse(422, "invalid_params", error.message);
      }
      return errorResponse(422, "invalid_params", messageOf(error));
    }

    try {
      const draws = getAllDrawsAsc(db);
      const latestIssue = draws.at(-1)?.issue;
      const targetIssue = latestIssue ? getNextIssue(latestIssue, now()) : null;

      return Response.json({
        ...generate(draws, params, { seed: nextSeed() }),
        targetIssue,
      });
    } catch (error) {
      if (error instanceof GenerationImpossibleError) {
        return errorResponse(422, "generation_impossible", error.message);
      }
      return errorResponse(500, "generation_failed", messageOf(error));
    }
  };
}
