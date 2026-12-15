import {
  useState,
  useRef,
  useEffect,
} from "react";

import type {
  OptimizationResult,
} from "../engine/optimizer";

import type {
  SensitivityResult,
} from "../engine/explainability";

import type {
  WorkerRequest,
  WorkerResponse,
} from "../workers/optimization.worker";

export function useOptimization() {

  const workerRef = useRef<Worker | null>(null);

  const [result, setResult] =
    useState<OptimizationResult | null>(null);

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
    setSensitivity(null);
    setError(null);
  }

  function run(request: WorkerRequest) {

    cancel();
    setError(null);

    if (request.mode === "optimize") {
      setResult(null);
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
      } else if (message.kind === "sensitivity") {
        setSensitivity(message.result);
      } else {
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
    sensitivity,
    busy,
    error,
    run,
    cancel,
    invalidate,
  };
}
