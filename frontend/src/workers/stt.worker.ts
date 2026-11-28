import { pipeline, env } from "@huggingface/transformers";
env.allowLocalModels = false;
type TranscriberFn = (audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text?: string } | Array<{ text?: string }>>;
let transcriberPromise: Promise<TranscriberFn> | null = null;
let loadedModelId = "";
async function loadTranscriber(): Promise<{ fn: TranscriberFn; modelId: string }> {
  if (!transcriberPromise) {
    transcriberPromise = (async () => {
      try {
        loadedModelId = "onnx-community/moonshine-tiny";
        const pipe = await pipeline("automatic-speech-recognition", loadedModelId, {
          dtype: "q8",
        });
        return pipe as unknown as TranscriberFn;
      } catch {
        loadedModelId = "onnx-community/whisper-tiny.en";
        const pipe = await pipeline("automatic-speech-recognition", loadedModelId, {
          dtype: "q8",
        });
        return pipe as unknown as TranscriberFn;
      }
    })();
  }
  const fn = await transcriberPromise;
  return { fn, modelId: loadedModelId };
}
self.addEventListener("message", async (event: MessageEvent) => {
  const { type, id, audio } = event.data as { type: string; id?: string; audio?: Float32Array };
  if (type === "warmup") {
    try {
      self.postMessage({ type: "status", status: "loading" });
      const { modelId } = await loadTranscriber();
      self.postMessage({ type: "status", status: "ready", modelId });
    } catch (err) {
      self.postMessage({
        type: "error",
        error: err instanceof Error ? err.message : "Failed to initialize speech model",
      });
    }
    return;
  }
  if (type === "transcribe" && audio) {
    try {
      const { fn } = await loadTranscriber();
      const result = await fn(audio, {
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const text = Array.isArray(result) ? result[0]?.text || "" : result?.text || "";
      self.postMessage({ type: "transcript", id, text: text.trim() });
    } catch (err) {
      self.postMessage({
        type: "error",
        id,
        error: err instanceof Error ? err.message : "Transcription failed",
      });
    }
  }
});
