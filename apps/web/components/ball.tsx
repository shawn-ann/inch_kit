type BallColor = "red" | "blue";

const COLOR_CLASS: Record<BallColor, string> = {
  red: "bg-[#E11D48]",
  blue: "bg-[#2563EB]",
};

export function Ball({
  value,
  color,
  hit = false,
}: {
  value: string;
  color: BallColor;
  hit?: boolean;
}) {
  return (
    <span
      className="relative inline-flex shrink-0"
      aria-label={hit ? `${value} 命中` : undefined}
    >
      <span
        data-color={color}
        className={`inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${COLOR_CLASS[color]}`}
      >
        {value}
      </span>
      {hit ? (
        <span
          data-hit-badge="true"
          className="absolute -top-1.5 -right-1.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0F172A] text-[8px] font-bold leading-none text-white"
        >
          中
        </span>
      ) : null}
    </span>
  );
}

export function DrawBalls({
  reds,
  blue,
  matchedReds,
  blueMatched = false,
}: {
  reds: string[];
  blue: string;
  matchedReds?: string[];
  blueMatched?: boolean;
}) {
  const matched = new Set(matchedReds ?? []);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {reds.map((red) => (
        <Ball key={red} value={red} color="red" hit={matched.has(red)} />
      ))}
      <Ball value={blue} color="blue" hit={blueMatched} />
    </div>
  );
}
