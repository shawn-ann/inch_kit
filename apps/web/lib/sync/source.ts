import { z } from "zod";
import { normalizeDraws } from "@inchkit/core";
import type { Draw } from "@inchkit/core";

const SOURCE_URL =
  "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice";

const REQUEST_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
  Referer: "https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "zh-CN,zh;q=0.9",
};

const recordSchema = z.object({
  code: z.string(),
  date: z.string(),
  red: z.string(),
  blue: z.string(),
});

const responseSchema = z.object({
  state: z.number(),
  message: z.string().optional().default(""),
  total: z.number(),
  result: z
    .array(recordSchema)
    .nullish()
    .transform((value) => value ?? []),
});

export type Fetcher = typeof fetch;

export class OfficialSourceError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "OfficialSourceError";
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function fetchDrawPage(
  pageNo: number,
  pageSize: number,
  fetcher: Fetcher = fetch,
): Promise<{ total: number; draws: Draw[] }> {
  const url = new URL(SOURCE_URL);
  url.searchParams.set("name", "ssq");
  url.searchParams.set("pageNo", String(pageNo));
  url.searchParams.set("pageSize", String(pageSize));
  url.searchParams.set("systemType", "PC");

  let response: Response;
  try {
    response = await fetcher(url.toString(), {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new OfficialSourceError(
      `请求官网失败: ${errorMessage(error)}`,
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new OfficialSourceError(`官网返回 HTTP ${response.status}`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new OfficialSourceError(
      `官网响应不是合法 JSON: ${errorMessage(error)}`,
      { cause: error },
    );
  }

  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new OfficialSourceError(`官网响应结构异常: ${parsed.error.message}`);
  }

  if (parsed.data.state !== 0) {
    throw new OfficialSourceError(
      `官网返回错误状态: ${parsed.data.state} ${parsed.data.message}`,
    );
  }

  if (parsed.data.result.length === 0) {
    throw new OfficialSourceError("官网返回结果为空");
  }

  try {
    return {
      total: parsed.data.total,
      draws: normalizeDraws(parsed.data.result),
    };
  } catch (error) {
    throw new OfficialSourceError(
      `官网开奖数据校验失败: ${errorMessage(error)}`,
      { cause: error },
    );
  }
}
