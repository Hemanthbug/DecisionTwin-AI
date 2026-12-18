import { useEffect, useRef, useState } from "react";

import type { BusinessScenario, BootstrapEntry } from "../types";
import type { simulateMonteCarlo } from "../engine/monteCarlo";
import type { WorkerResponse } from "../workers/optimization.worker";

type SimulationResult = ReturnType<typeof simulateMonteCarlo>;

interface CompletedSimulation {
  scenario: BusinessScenario;
  bootstrap: BootstrapEntry[];
  result: SimulationResult | null;
  error: string | null;
}

export function useSimulation(
  scenario: BusinessScenario,
  bootstrap: BootstrapEntry[],
  validationError: string | null,
  debounceMs = 180,
  enabled = true
) {
  const workerRef = useRef<Worker | null>(null);
  const generationRef = useRef(0);
  const [completed, setCompleted] =
    useState<CompletedSimulation | null>(null);

  useEffect(() => {
    const generation = ++generationRef.current;
    const previousWorker = workerRef.current;
    previousWorker?.terminate();
    workerRef.current = null;

    if (!enabled || validationError) {
      return;
    }

    const timeout = window.setTimeout(() => {
      let worker: Worker;

      try {
        worker = new Worker(
          new URL("../workers/optimization.worker.ts", import.meta.url),
          { type: "module" }
        );
      } catch (error) {
        setCompleted({
          scenario,
          bootstrap,
          result: null,
          error: error instanceof Error
            ? error.message
            : "Unable to start simulation worker.",
        });
        return;
      }

      workerRef.current = worker;

      const finish = (result: SimulationResult | null, error: string | null) => {
        worker.terminate();
        if (workerRef.current === worker) {
          workerRef.current = null;
        }
        if (generationRef.current === generation) {
          setCompleted({ scenario, bootstrap, result, error });
        }
      };

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        if (
          workerRef.current !== worker
          || generationRef.current !== generation
        ) {
          return;
        }
        const message = event.data;
        if (message.kind === "simulation") {
          finish(message.result, null);
        } else if (message.kind === "error") {
          finish(null, message.message);
        } else {
          finish(null, "Simulation worker returned an unexpected result.");
        }
      };

      worker.onerror = event => {
        if (
          workerRef.current !== worker
          || generationRef.current !== generation
        ) {
          return;
        }
        finish(null, event.message || "Background simulation failed.");
      };

      try {
        worker.postMessage({ mode: "simulation", scenario, bootstrap });
      } catch (error) {
        finish(
          null,
          error instanceof Error
            ? error.message
            : "Unable to send simulation inputs."
        );
      }
    }, debounceMs);

    return () => {
      window.clearTimeout(timeout);
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      generationRef.current += 1;
    };
  }, [scenario, bootstrap, validationError, debounceMs, enabled]);

  const matchesInputs = enabled
    && completed?.scenario === scenario
    && completed.bootstrap === bootstrap;

  return {
    result: matchesInputs ? completed.result : null,
    error: enabled
      ? matchesInputs ? completed.error : validationError
      : null,
    busy: enabled
      && !validationError
      && (!matchesInputs || completed.error === null && completed.result === null),
  };
}
