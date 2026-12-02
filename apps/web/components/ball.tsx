type BallColor = "red" | "blue";

const COLOR_CLASS: Record<BallColor, string> = {
  red: "bg-[#E11D48]",
  blue: "bg-[#2563EB]",
};

export function Ball({ value, color }: { value: string; color: BallColor }) {
  return (
    <span
      data-color={color}
      className={`inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${COLOR_CLASS[color]}`}
    >
      {value}
    </span>
  );
}

export function DrawBalls({ reds, blue }: { reds: string[]; blue: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {reds.map((red) => (
        <Ball key={red} value={red} color="red" />
      ))}
      <Ball value={blue} color="blue" />
    </div>
  );
}
