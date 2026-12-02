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
  it("renders a short light success message and closes after the duration", () => {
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
    expect(screen.getByTestId("toast")).toHaveClass(
      "w-fit",
      "max-w-[80%]",
      "bg-white",
    );
    expect(screen.getByTestId("toast")).not.toHaveClass("bg-[#0F172A]");

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses a warning status for duplicate messages", () => {
    render(
      <Toast
        message="该号码已保存"
        tone="warning"
        onClose={() => {}}
        duration={3000}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("该号码已保存");
    expect(screen.getByTestId("toast")).toHaveClass("border-[#FDE68A]");
  });

  it("uses an alert role for errors", () => {
    render(
      <Toast message="保存失败" tone="error" onClose={() => {}} duration={3000} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("保存失败");
    expect(screen.getByTestId("toast")).toHaveClass("border-[#FECACA]");
  });
});
