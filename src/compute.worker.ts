import {
  executeJob,
  type ComputeJob,
  type ComputeMessage,
} from "./compute-job";
import { loadWasmColor } from "./wasm-color";
// Keep the worker entry free of DOM access. Main-thread cancellation terminates it.
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ComputeJob>) => void) | null;
  postMessage: (message: ComputeMessage, transfer?: Transferable[]) => void;
};
scope.onmessage = async (event) => {
  try {
    const colorize =
      event.data.kind === "plot" && event.data.mode === "complex"
        ? await loadWasmColor()
        : undefined;
    const result = executeJob(
      event.data,
      (percent) => scope.postMessage({ type: "progress", percent }),
      colorize,
    );
    scope.postMessage(
      { type: "result", result },
      result.kind === "raster" ? [result.pixels.buffer as ArrayBuffer] : [],
    );
  } catch (error) {
    scope.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Calculation failed.",
    });
  }
};
