// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GENERATION_PARAMS,
  type Candidate,
  type GenerationParams,
} from "@inchkit/core";
import { CandidateCard } from "./candidate-card";
import { GeneratePage } from "./generate-page";
import { ParameterPanel } from "./parameter-panel";

afterEach(() => {
  cleanup();
});

const candidate: Candidate = {
  reds: ["02", "14", "19", "21", "24", "27"],
  blue: "10",
  strategy: "balanced",
  strategyLabel: "均衡型",
  metrics: { sum: 107 },
  explanation: "策略：均衡型 · 近 50 期 · 和值：107",
};

function params(overrides: Partial<GenerationParams> = {}): GenerationParams {
  return { ...DEFAULT_GENERATION_PARAMS, ...overrides };
}

describe("ParameterPanel", () => {
  it("renders the default range, count and dimensions", () => {
    render(
      <ParameterPanel
        params={params()}
        onChange={() => {}}
        onGenerate={() => {}}
        loading={false}
      />,
    );

    expect(screen.getByRole("button", { name: "50期" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "5组" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "冷热" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "遗漏" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "和值" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("reports range and dimension changes", () => {
    const onChange = vi.fn();
    render(
      <ParameterPanel
        params={params()}
        onChange={onChange}
        onGenerate={() => {}}
        loading={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "100期" }));
    expect(onChange).toHaveBeenCalledWith(params({ range: 100 }));

    fireEvent.click(screen.getByRole("button", { name: "奇偶" }));
    expect(onChange).toHaveBeenCalledWith(
      params({ dimensions: [...DEFAULT_GENERATION_PARAMS.dimensions, "odd-even"] }),
    );
  });

  it("disables generation when no dimension is selected", () => {
    render(
      <ParameterPanel
        params={params({ dimensions: [] })}
        onChange={() => {}}
        onGenerate={() => {}}
        loading={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: /重新生成/ }),
    ).toBeDisabled();
  });
});

describe("CandidateCard", () => {
  it("shows the strategy, numbers and explanation", () => {
    render(
      <CandidateCard candidate={candidate} selected={false} onToggle={() => {}} />,
    );

    expect(screen.getByText("均衡型")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText(/和值：107/)).toBeInTheDocument();
  });

  it("reports selection changes", () => {
    const onToggle = vi.fn();
    render(
      <CandidateCard candidate={candidate} selected={false} onToggle={onToggle} />,
    );

    fireEvent.click(screen.getByRole("checkbox"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

describe("GeneratePage", () => {
  it("starts with the parameter panel and an empty candidate state", () => {
    render(<GeneratePage />);

    expect(screen.getByText("还没有候选号码")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /生成 5 组/ })).toBeInTheDocument();
  });
});
