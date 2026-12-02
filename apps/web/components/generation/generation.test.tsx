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
  explanation: "参考近 50 期 · 和值：107",
};

function params(overrides: Partial<GenerationParams> = {}): GenerationParams {
  return { ...DEFAULT_GENERATION_PARAMS, ...overrides };
}

describe("ParameterPanel", () => {
  it("renders defaults: all strategies, sum constraint, no display metrics", () => {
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

    for (const label of ["热号型", "冷号型", "遗漏型", "均衡型", "随机对照"]) {
      expect(screen.getByRole("button", { name: label })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }

    expect(screen.getByRole("button", { name: "和值" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "连号/重号" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("reports range, strategy, constraint and display changes", () => {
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
      params({ constraints: ["sum", "odd-even"] }),
    );

    fireEvent.click(screen.getByRole("button", { name: "随机对照" }));
    expect(onChange).toHaveBeenCalledWith(
      params({
        strategies: ["hot", "cold", "omission", "balanced"],
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "连号/重号" }));
    expect(onChange).toHaveBeenCalledWith(
      params({ displayMetrics: ["consecutive-repeat"] }),
    );
  });

  it("shows group descriptions and opens the rule help sheet", () => {
    render(
      <ParameterPanel
        params={params()}
        onChange={() => {}}
        onGenerate={() => {}}
        loading={false}
      />,
    );

    expect(screen.getByText("决定号码偏向哪种历史特征")).toBeInTheDocument();
    expect(screen.getByText("所有候选都必须满足")).toBeInTheDocument();
    expect(
      screen.getByText("只影响说明，不参与生成或过滤"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "规则说明 ?" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "规则说明" })).toBeInTheDocument();
  });

  it("disables generation when no strategy is selected", () => {
    render(
      <ParameterPanel
        params={params({ strategies: [] })}
        onChange={() => {}}
        onGenerate={() => {}}
        loading={false}
      />,
    );

    expect(screen.getByRole("button", { name: /重新生成/ })).toBeDisabled();
    expect(screen.getByText("至少选择一个生成策略")).toBeInTheDocument();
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
