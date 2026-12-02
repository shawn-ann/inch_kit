// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PickRecord } from "../../lib/db/picks";
import { PickCard } from "./pick-card";
import { PicksPage } from "./picks-page";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const pick: PickRecord = {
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
};

describe("PickCard", () => {
  it("renders the numbers, strategy, range, time and status", () => {
    render(<PickCard pick={pick} onDelete={() => {}} />);

    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("均衡型")).toBeInTheDocument();
    expect(screen.getAllByText(/近 50 期/).length).toBeGreaterThan(0);
    expect(screen.getByText("目标期号 2026139")).toBeInTheDocument();
    expect(screen.getByText(/2026\/12\/02/)).toBeInTheDocument();
    expect(screen.getByText("待开奖")).toBeInTheDocument();
  });

  it("confirms before deleting", () => {
    const onDelete = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<PickCard pick={pick} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    expect(confirm).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledWith(1);
  });

  it("does not delete when confirmation is cancelled", () => {
    const onDelete = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<PickCard pick={pick} onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    expect(onDelete).not.toHaveBeenCalled();
  });
});

describe("PicksPage", () => {
  it("shows an empty state with a link to generate", () => {
    render(<PicksPage initialPicks={[]} />);

    expect(screen.getByText("还没有保存的号码")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "去生成" })).toHaveAttribute(
      "href",
      "/generate",
    );
  });

  it("renders saved picks", () => {
    render(<PicksPage initialPicks={[pick]} />);

    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("待开奖")).toBeInTheDocument();
  });
});
