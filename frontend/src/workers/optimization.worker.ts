import type {
  BusinessScenario,
  BootstrapEntry,
  OptimizationConstraints,
} from "../types";

import {
  optimize,
  type OptimizationResult,
} from "../engine/optimizer";

import {
  fixedCostSensitivity,
  type SensitivityResult,
} from "../engine/explainability";

export interface WorkerRequest {
  mode: "optimize" | "sensitivity";
  scenario: BusinessScenario;
  bootstrap: BootstrapEntry[];
  constraints: OptimizationConstraints;
  extraOrders: number[];
}

export type WorkerResponse =
  | {
      kind: "optimization";
      result: OptimizationResult;
    }
  | {
      kind: "sensitivity";
      result: SensitivityResult[];
    }
  | {
      kind: "error";
      message: string;
    };

const scope = self as unknown as {
  onmessage:
    ((event: MessageEvent<WorkerRequest>) => void)
    | null;

  postMessage: (message: WorkerResponse) => void;
};

scope.onmessage = event => {

  const {
    mode,
    scenario,
    bootstrap,
    constraints,
    extraOrders,
  } = event.data;

  try {

    if (mode === "sensitivity") {

      scope.postMessage({
        kind: "sensitivity",
        result: fixedCostSensitivity(
          scenario,
          bootstrap,
          constraints,
          extraOrders
        ),
      });

    } else {

      scope.postMessage({
        kind: "optimization",
        result: optimize(
          scenario,
          bootstrap,
          constraints,
          extraOrders
        ),
      });
    }

  } catch (error) {

    scope.postMessage({
      kind: "error",
      message: error instanceof Error
        ? error.message
        : "Calculation failed.",
    });
  }
};
