// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toast } from "./toast";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Toast", () => {
  it("renders the message and closes after the duration", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <Toast
        message="已保存 2 注"
        tone="success"
        onClose={onClose}
        duration={3000}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("已保存 2 注");

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses an alert role for errors", () => {
    render(
      <Toast message="保存失败" tone="error" onClose={() => {}} duration={3000} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("保存失败");
  });
});
