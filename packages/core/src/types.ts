export type Draw = {
  issue: string;
  drawDate: string;
  reds: string[];
  blue: string;
};

export type OfficialDrawRecord = {
  code: string;
  date: string;
  red: string;
  blue: string;
};

export type OfficialDrawResponse = {
  state: number;
  message: string;
  total: number;
  result: OfficialDrawRecord[];
};

export type StatsRange = 30 | 50 | 100 | "all";

export type NumberCount = {
  number: string;
  count: number;
};

export type Omission = {
  number: string;
  value: number;
};

export type SumPoint = {
  issue: string;
  value: number;
};

export type OddEvenPoint = {
  issue: string;
  odd: number;
  even: number;
};

export type BigSmallPoint = {
  issue: string;
  big: number;
  small: number;
};

export type ZonePoint = {
  issue: string;
  zones: [number, number, number];
};

export type ConsecutiveRepeatPoint = {
  issue: string;
  consecutive: number;
  repeat: number;
};

export type StatsPayload = {
  range: number;
  hotCold: { red: NumberCount[]; blue: NumberCount[] };
  omissions: { red: Omission[]; blue: Omission[] };
  sums: SumPoint[];
  oddEven: OddEvenPoint[];
  bigSmall: BigSmallPoint[];
  zones: ZonePoint[];
  consecutiveRepeat: ConsecutiveRepeatPoint[];
};
