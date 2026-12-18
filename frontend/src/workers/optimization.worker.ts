import type {
  BusinessScenario,
  BootstrapEntry,
  OptimizationConstraints,
} from "../types";

import {
  evaluateCandidate,
  optimize,
  type EvaluatedCandidate,
  type OptimizationResult,
} from "../engine/optimizer";

import {
  fixedCostSensitivity,
  type SensitivityResult,
} from "../engine/explainability";
import { simulateMonteCarlo } from "../engine/monteCarlo";

export interface SimulationWorkerRequest {
  mode: "simulation";
  scenario: BusinessScenario;
  bootstrap: BootstrapEntry[];
}

export interface OptimizationWorkerRequest {
  mode: "optimize" | "sensitivity";
  scenario: BusinessScenario;
  bootstrap: BootstrapEntry[];
  constraints: OptimizationConstraints;
  extraOrders: number[];
}

export type WorkerRequest =
  | SimulationWorkerRequest
  | OptimizationWorkerRequest;

export type WorkerResponse =
  | {
      kind: "simulation";
      result: ReturnType<typeof simulateMonteCarlo>;
    }
  | {
      kind: "optimization";
      result: OptimizationResult;
      baseline: EvaluatedCandidate;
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
  const request = event.data;

  try {

    if (request.mode === "simulation") {

      scope.postMessage({
        kind: "simulation",
        result: simulateMonteCarlo(
          request.scenario,
          request.bootstrap
        ),
      });

    } else if (request.mode === "sensitivity") {

      scope.postMessage({
        kind: "sensitivity",
        result: fixedCostSensitivity(
          request.scenario,
          request.bootstrap,
          request.constraints,
          request.extraOrders
        ),
      });

    } else {
      const result = optimize(
        request.scenario,
        request.bootstrap,
        request.constraints,
        request.extraOrders
      );
      scope.postMessage({
        kind: "optimization",
        result,
        baseline: evaluateCandidate(
          request.scenario,
          request.bootstrap,
          request.constraints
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
