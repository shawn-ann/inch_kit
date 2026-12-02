// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SelectionBar } from "./selection-bar";

afterEach(() => {
  cleanup();
});

describe("SelectionBar", () => {
  it("does not render when nothing is selected", () => {
    render(<SelectionBar count={0} onSave={() => {}} saving={false} />);

    expect(screen.queryByRole("button", { name: "确定选择" })).not.toBeInTheDocument();
    expect(screen.queryByText(/已选/)).not.toBeInTheDocument();
  });

  it("shows the count and saves when candidates are selected", () => {
    const onSave = vi.fn();
    render(<SelectionBar count={2} onSave={onSave} saving={false} />);

    expect(screen.getByText(/已选/)).toHaveTextContent("已选 2 组");
    fireEvent.click(screen.getByRole("button", { name: "确定选择" }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("disables the button while saving", () => {
    render(<SelectionBar count={1} onSave={() => {}} saving />);

    expect(screen.getByRole("button", { name: "保存中…" })).toBeDisabled();
  });
});
