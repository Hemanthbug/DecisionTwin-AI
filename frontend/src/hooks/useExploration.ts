import { useEffect, useState } from "react";
import type { Request, Exploration } from "../engine/exploration";

type Reply = { result?: Exploration; error?: string };

export function useExploration(request: Request) {
  const [completed,setCompleted] = useState<Reply & { request: Request }>();
  useEffect(() => {
    let worker: Worker | undefined;
    let active = true;
    function finish(reply: Reply) {
      if (active) setCompleted({...reply,request});
      worker?.terminate();
    }
    const timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL("../workers/exploration.worker.ts",import.meta.url),{type:"module"});
        worker.onmessage = event => finish(event.data);
        worker.onerror = event => finish({error:event.message || "Sensitivity calculation failed."});
        worker.postMessage(request);
      } catch (error) {
        finish({error:String(error)});
      }
    },180);
    return () => {
      active = false;
      clearTimeout(timer);
      worker?.terminate();
    };
  },[request]);
  return completed?.request === request ? completed : undefined;
}
