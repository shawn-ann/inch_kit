const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DRAW_WEEKDAYS = new Set([0, 2, 4]);
const DRAW_HOUR = 21;
const DRAW_MINUTE = 15;

function shanghaiParts(date: Date): {
  year: number;
  month: number;
  day: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const value = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");

  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
  };
}

function nextDraw(now: Date): { year: number; timestamp: number } {
  const { year, month, day } = shanghaiParts(now);

  for (let offset = 0; offset <= 8; offset += 1) {
    const localMidnight = Date.UTC(year, month - 1, day + offset);
    const weekday = new Date(localMidnight).getUTCDay();

    if (!DRAW_WEEKDAYS.has(weekday)) {
      continue;
    }

    const timestamp =
      Date.UTC(
        year,
        month - 1,
        day + offset,
        DRAW_HOUR,
        DRAW_MINUTE,
      ) - SHANGHAI_OFFSET_MS;

    if (timestamp > now.getTime()) {
      return {
        year: new Date(localMidnight).getUTCFullYear(),
        timestamp,
      };
    }
  }

  throw new Error("无法计算下一期开奖时间");
}

export function getNextIssue(latestIssue: string, now = new Date()): string {
  if (!/^\d{7}$/.test(latestIssue)) {
    throw new Error(`无效期号: ${latestIssue}`);
  }

  const latestYear = Number(latestIssue.slice(0, 4));
  const nextYear = nextDraw(now).year;

  if (nextYear > latestYear) {
    return `${nextYear}001`;
  }

  const nextNumber = Number(latestIssue.slice(4)) + 1;
  return `${latestYear}${String(nextNumber).padStart(3, "0")}`;
}
