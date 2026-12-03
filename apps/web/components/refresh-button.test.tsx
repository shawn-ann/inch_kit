// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RefreshButton } from "./refresh-button";

afterEach(() => {
  cleanup();
});

describe("RefreshButton", () => {
  it("calls refresh when clicked", () => {
    const onClick = vi.fn();
    render(<RefreshButton onClick={onClick} loading={false} />);

    fireEvent.click(screen.getByRole("button", { name: "刷新开奖数据" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("shows loading and disables the button while refreshing", () => {
    render(<RefreshButton onClick={() => {}} loading />);

    expect(screen.getByRole("button", { name: "刷新开奖数据" })).toBeDisabled();
    expect(screen.getByText("刷新中…")).toBeInTheDocument();
  });
});
