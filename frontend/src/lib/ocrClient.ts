export function parseResumeWithOcr(bytes: ArrayBuffer): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const worker = new Worker(new URL("../workers/ocr.worker.ts", import.meta.url));
    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as { type: string; text?: string; error?: string };
      if (data.type === "result") {
        worker.terminate();
        resolve((data.text || "").trim());
        return;
      }
      if (data.type === "error") {
        worker.terminate();
        reject(new Error(data.error || "Could not scan resume."));
      }
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("Resume scanner failed to start."));
    };
    worker.postMessage({ type: "parse", bytes }, [bytes]);
  });
}
