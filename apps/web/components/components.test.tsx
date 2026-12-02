// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Draw } from "@inchkit/core";
import { Ball } from "./ball";
import { DrawList } from "./draw-list";
import { LotteryTabs } from "./lottery-tabs";
import { RangeSwitcher } from "./range-switcher";

const draw: Draw = {
  issue: "2026138",
  drawDate: "2026-12-01",
  reds: ["02", "14", "19", "21", "24", "27"],
  blue: "10",
};

afterEach(() => {
  cleanup();
});

describe("Ball", () => {
  it("renders a two-digit number with the requested color", () => {
    render(<Ball value="02" color="red" />);

    const ball = screen.getByText("02");
    expect(ball).toHaveAttribute("data-color", "red");
    expect(ball).toHaveClass("h-[26px]", "w-[26px]");
  });
});

describe("RangeSwitcher", () => {
  it("renders all ranges and reports the selected one", () => {
    const onChange = vi.fn();
    render(<RangeSwitcher value={30} onChange={onChange} />);

    expect(screen.getByRole("button", { name: "30期" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "50期" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "100期" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "全部" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "全部" }));
    expect(onChange).toHaveBeenCalledWith("all");
  });
});

describe("LotteryTabs", () => {
  it("renders the three tabs and marks the active one", () => {
    render(<LotteryTabs active="generate" />);

    expect(screen.getByRole("link", { name: "走势" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "生成" })).toHaveAttribute(
      "href",
      "/generate",
    );
    expect(screen.getByRole("link", { name: "我的" })).toHaveAttribute(
      "href",
      "/picks",
    );
    expect(screen.getByRole("link", { name: "生成" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("renders an action above the tabs", () => {
    render(
      <LotteryTabs active="generate" action={<span>已选 2 组</span>} />,
    );

    expect(screen.getByText("已选 2 组")).toBeInTheDocument();
  });
});

describe("DrawList", () => {
  it("renders draws and calls load more", () => {
    const onLoadMore = vi.fn();
    render(<DrawList draws={[draw]} onLoadMore={onLoadMore} hasMore />);

    expect(screen.getByText("2026138")).toBeInTheDocument();
    expect(screen.getByText("2026-12-01")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "加载更多" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("hides load more when there are no more draws", () => {
    render(
      <DrawList draws={[draw]} onLoadMore={() => {}} hasMore={false} />,
    );

    expect(
      screen.queryByRole("button", { name: "加载更多" }),
    ).not.toBeInTheDocument();
  });
});
