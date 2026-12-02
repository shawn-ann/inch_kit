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
