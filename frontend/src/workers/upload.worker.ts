import { parseCsv } from "../upload/csv";
import {
  runPipeline,
  type PipelineOptions,
  type PipelineResult,
} from "../upload/pipeline";
import { validateDemoData } from "../services/demoData";

export interface UploadWorkerRequest {
  text: string;
  options: PipelineOptions;
}

export type UploadWorkerMessage =
  | { type: "progress"; stage: string; percent: number }
  | { type: "done"; result: PipelineResult }
  | { type: "error"; message: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<UploadWorkerRequest>) => void) | null;
  postMessage: (message: UploadWorkerMessage) => void;
};

scope.onmessage = event => {
  const post = (message: UploadWorkerMessage) => scope.postMessage(message);

  try {
    post({ type: "progress", stage: "Reading file", percent: 3 });
    const table = parseCsv(event.data.text);

    const result = runPipeline(table, event.data.options, (stage, percent) =>
      post({ type: "progress", stage, percent })
    );

    // Same checks the dashboard applies to the bundled dataset.
    validateDemoData(result.data);

    post({ type: "done", result });
  } catch (error) {
    post({
      type: "error",
      message: error instanceof Error ? error.message : "The analysis failed.",
    });
  }
};
