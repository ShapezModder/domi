export type SttStatus = "idle" | "loading" | "ready" | "error";
interface SttState {
  status: SttStatus;
  modelId: string;
  error: string;
}
type Listener = (state: SttState) => void;
let workerInstance: Worker | null = null;
let currentState: SttState = { status: "idle", modelId: "", error: "" };
const listeners = new Set<Listener>();
const pendingJobs = new Map<string, { resolve: (text: string) => void; reject: (err: Error) => void }>();
let jobCounter = 0;
function notify() {
  listeners.forEach((fn) => fn({ ...currentState }));
}
function ensureWorker(): Worker | null {
  if (typeof window === "undefined") return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL("../workers/stt.worker.ts", import.meta.url));
    workerInstance.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        type: string;
        id?: string;
        status?: SttStatus;
        modelId?: string;
        text?: string;
        error?: string;
      };
      if (data.type === "status" && data.status) {
        currentState = {
          status: data.status,
          modelId: data.modelId || currentState.modelId,
          error: "",
        };
        notify();
        return;
      }
      if (data.type === "transcript" && data.id) {
        const job = pendingJobs.get(data.id);
        if (job) {
          pendingJobs.delete(data.id);
          job.resolve((data.text || "").trim());
        }
        return;
      }
      if (data.type === "error") {
        if (data.id) {
          const job = pendingJobs.get(data.id);
          if (job) {
            pendingJobs.delete(data.id);
            job.reject(new Error(data.error || "Transcription failed"));
          }
        } else {
          currentState = {
            status: "error",
            modelId: currentState.modelId,
            error: data.error || "Voice model unavailable",
          };
          notify();
        }
      }
    };
  }
  return workerInstance;
}
export function warmupStt(): void {
  const worker = ensureWorker();
  if (!worker) return;
  if (currentState.status === "idle" || currentState.status === "error") {
    currentState = { ...currentState, status: "loading", error: "" };
    notify();
    worker.postMessage({ type: "warmup" });
  }
}
export function getSttState(): SttState {
  return { ...currentState };
}
export function subscribeSttState(listener: Listener): () => void {
  listeners.add(listener);
  listener({ ...currentState });
  return () => {
    listeners.delete(listener);
  };
}
export function transcribeAudio(audio: Float32Array): Promise<string> {
  const worker = ensureWorker();
  if (!worker) {
    return Promise.reject(new Error("Speech worker unavailable"));
  }
  const id = `stt-${++jobCounter}`;
  return new Promise<string>((resolve, reject) => {
    pendingJobs.set(id, { resolve, reject });
    worker.postMessage({ type: "transcribe", id, audio }, [audio.buffer]);
  });
}
