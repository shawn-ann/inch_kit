// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PickRecordWithResult } from "../../lib/db/picks";
import { PickCard } from "./pick-card";
import { PicksPage } from "./picks-page";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const basePick: PickRecordWithResult = {
  id: 1,
  reds: ["02", "14", "19", "21", "24", "27"],
  blue: "10",
  strategy: "balanced",
  targetIssue: "2026139",
  referenceRange: 50,
  strategies: ["hot", "cold", "omission", "balanced", "random"],
  constraints: ["sum"],
  displayMetrics: [],
  metrics: { sum: 107 },
  explanation: "参考近 50 期 · 和值：107",
  status: "pending",
  selectedAt: Date.UTC(2026, 11, 2, 10, 0),
  createdAt: Date.UTC(2026, 11, 2, 10, 0),
  result: { status: "pending", targetIssue: "2026139" },
};

const draw = {
  issue: "2026139",
  drawDate: "2026-12-03",
  reds: ["02", "14", "19", "01", "03", "04"],
  blue: "10",
};

const winningPick: PickRecordWithResult = {
  ...basePick,
  result: {
    status: "settled",
    targetIssue: "2026139",
    match: {
      level: 5,
      redHits: ["02", "14", "19"],
      redHitCount: 3,
      blueHit: true,
    },
    draw,
  },
};

const losingPick: PickRecordWithResult = {
  ...basePick,
  id: 2,
  result: {
    status: "settled",
    targetIssue: "2026139",
    match: {
      level: null,
      redHits: ["02", "14", "19"],
      redHitCount: 3,
      blueHit: false,
    },
    draw: { ...draw, blue: "11" },
  },
};

const noTargetPick: PickRecordWithResult = {
  ...basePick,
  id: 3,
  targetIssue: null,
  result: { status: "no-target" },
};

describe("PickCard", () => {
  it("renders the numbers, strategy, range, time and pending status", () => {
    render(<PickCard pick={basePick} onDelete={() => {}} />);

    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("均衡型")).toBeInTheDocument();
    expect(screen.getAllByText(/近 50 期/).length).toBeGreaterThan(0);
    expect(screen.getByText("目标期号 2026139")).toBeInTheDocument();
    expect(screen.getByText(/2026\/12\/02/)).toBeInTheDocument();
    expect(screen.getByText("待开奖")).toBeInTheDocument();
    expect(screen.queryByText("开奖号码")).not.toBeInTheDocument();
  });

  it("renders the prize level, hit detail, draw numbers and hit markers", () => {
    render(<PickCard pick={winningPick} onDelete={() => {}} />);

    expect(screen.getByText("五等奖")).toBeInTheDocument();
    expect(
      screen.getByText("命中 3 红 + 1 蓝 · 五等奖"),
    ).toBeInTheDocument();
    expect(screen.getByText("开奖号码")).toBeInTheDocument();
    expect(screen.getAllByText("2026139").length).toBeGreaterThan(0);
    expect(screen.getByText("2026-12-03")).toBeInTheDocument();
    expect(screen.getByLabelText("02 命中")).toBeInTheDocument();
    expect(screen.getByLabelText("14 命中")).toBeInTheDocument();
    expect(screen.getByLabelText("19 命中")).toBeInTheDocument();
    expect(screen.getByLabelText("10 命中")).toBeInTheDocument();
    expect(screen.queryByLabelText("21 命中")).not.toBeInTheDocument();
    expect(screen.queryByText("待开奖")).not.toBeInTheDocument();
  });

  it("renders no-prize results with hit detail", () => {
    render(<PickCard pick={losingPick} onDelete={() => {}} />);

    expect(screen.getByText("未中奖")).toBeInTheDocument();
    expect(screen.getByText("命中 3 红，蓝球未命中")).toBeInTheDocument();
    expect(screen.queryByText("五等奖")).not.toBeInTheDocument();
  });

  it("renders no-target picks without a winning status", () => {
    render(<PickCard pick={noTargetPick} onDelete={() => {}} />);

    expect(screen.getAllByText(/目标期号未指定/).length).toBeGreaterThan(0);
    expect(screen.queryByText("待开奖")).not.toBeInTheDocument();
    expect(screen.queryByText("未中奖")).not.toBeInTheDocument();
    expect(screen.queryByText("开奖号码")).not.toBeInTheDocument();
  });

  it("confirms before deleting", () => {
    const onDelete = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<PickCard pick={basePick} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    expect(confirm).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it("does not delete when confirmation is cancelled", () => {
    const onDelete = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<PickCard pick={basePick} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    expect(onDelete).not.toHaveBeenCalled();
  });
});

describe("PicksPage", () => {
  it("shows an empty state with a link to generate", () => {
    render(
      <PicksPage initialPicks={[]} lastUpdated={null} syncError={null} />,
    );

    expect(screen.getByText("还没有保存的号码")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去生成" })).toHaveAttribute(
      "href",
      "/generate",
    );
  });

  it("renders saved picks", () => {
    render(
      <PicksPage
        initialPicks={[basePick]}
        lastUpdated={null}
        syncError={null}
      />,
    );

    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("待开奖")).toBeInTheDocument();
  });

  it("shows the update time and keeps results when sync fails", () => {
    render(
      <PicksPage
        initialPicks={[winningPick]}
        lastUpdated={Date.UTC(2026, 11, 3, 10, 0)}
        syncError="官网请求失败"
      />,
    );

    expect(screen.getByText(/开奖数据更新于 2026\/12\/03/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("官网请求失败");
    expect(screen.getByText("五等奖")).toBeInTheDocument();
  });
});
