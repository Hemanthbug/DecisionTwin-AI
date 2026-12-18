import {
  useState,
  useRef,
  useEffect,
} from "react";

import type {
  EvaluatedCandidate,
  OptimizationResult,
} from "../engine/optimizer";

import type {
  SensitivityResult,
} from "../engine/explainability";

import type {
  OptimizationWorkerRequest,
  WorkerResponse,
} from "../workers/optimization.worker";

export function useOptimization() {

  const workerRef = useRef<Worker | null>(null);

  const [result, setResult] =
    useState<OptimizationResult | null>(null);

  const [baselineCandidate, setBaselineCandidate] =
    useState<EvaluatedCandidate | null>(null);

  const [sensitivity, setSensitivity] =
    useState<SensitivityResult[] | null>(null);

  const [busy, setBusy] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  function cancel() {

    workerRef.current?.terminate();
    workerRef.current = null;

    setBusy(false);
  }

  function invalidate() {

    cancel();

    setResult(null);
    setBaselineCandidate(null);
    setSensitivity(null);
    setError(null);
  }

  function run(request: OptimizationWorkerRequest) {

    cancel();
    setError(null);

    if (request.mode === "optimize") {
      setResult(null);
      setBaselineCandidate(null);
    } else {
      setSensitivity(null);
    }

    setBusy(true);

    let worker: Worker;

    try {

      worker = new Worker(
        new URL(
          "../workers/optimization.worker.ts",
          import.meta.url
        ),
        { type: "module" }
      );

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Unable to start computation worker."
      );

      setBusy(false);
      return;
    }

    workerRef.current = worker;

    function finish() {

      worker.terminate();

      if (workerRef.current === worker) {
        workerRef.current = null;
        setBusy(false);
      }
    }

    worker.onmessage = (
      event: MessageEvent<WorkerResponse>
    ) => {

      // Ignore responses from obsolete requests.
      if (workerRef.current !== worker) return;

      const message = event.data;

      if (message.kind === "optimization") {
        setResult(message.result);
        setBaselineCandidate(message.baseline);
      } else if (message.kind === "sensitivity") {
        setSensitivity(message.result);
      } else if (message.kind === "error") {
        setError(message.message);
      }

      finish();
    };

    worker.onerror = event => {

      if (workerRef.current !== worker) return;

      setError(
        event.message || "Background calculation failed."
      );

      finish();
    };

    try {
      worker.postMessage(request);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send computation inputs."
      );
      finish();
    }
  }

  useEffect(() => {

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };

  }, []);

  return {
    result,
    baselineCandidate,
    sensitivity,
    busy,
    error,
    run,
    cancel,
    invalidate,
  };
}
