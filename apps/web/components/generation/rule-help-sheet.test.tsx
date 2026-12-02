// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RuleHelpSheet } from "./rule-help-sheet";

afterEach(() => {
  cleanup();
});

describe("RuleHelpSheet", () => {
  it("does not render when closed", () => {
    render(<RuleHelpSheet open={false} range={50} onClose={() => {}} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explains strategies, constraints and display metrics", () => {
    render(<RuleHelpSheet open range={50} onClose={() => {}} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(/优先选近 50 期出现次数多的号码/)).toBeInTheDocument();
    expect(screen.getByText("和值")).toBeInTheDocument();
    expect(screen.getByText(/6 个红球之和 80–120/)).toBeInTheDocument();
    expect(screen.getByText(/只展示实际连号\/重号数量/)).toBeInTheDocument();
    expect(screen.getByText(/多个策略按选择顺序循环/)).toBeInTheDocument();
  });

  it("closes from the close button", () => {
    const onClose = vi.fn();
    render(<RuleHelpSheet open range={50} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "关闭规则说明" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
