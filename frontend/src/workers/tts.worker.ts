import { KokoroTTS } from "kokoro-js";
let ttsPromise: Promise<KokoroTTS> | null = null;
async function getKokoro(): Promise<KokoroTTS> {
  if (!ttsPromise) {
    ttsPromise = KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8",
    });
  }
  return ttsPromise;
}
self.addEventListener("message", async (event: MessageEvent) => {
  const { type, id, text } = event.data as { type: string; id?: string; text?: string };
  if (type === "warmup") {
    try {
      await getKokoro();
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({
        type: "error",
        error: err instanceof Error ? err.message : "Failed to initialize Kokoro TTS",
      });
    }
    return;
  }
  if (type === "speak" && text) {
    try {
      const tts = await getKokoro();
      const audio = await tts.generate(text, {
        voice: "bf_emma",
        speed: 0.88,
      });
      const blob = audio.toBlob();
      const buffer = await blob.arrayBuffer();
      self.postMessage({ type: "audio", id, buffer }, [buffer] as unknown as StructuredSerializeOptions);
    } catch (err) {
      self.postMessage({
        type: "error",
        id,
        error: err instanceof Error ? err.message : "Kokoro synthesis failed",
      });
    }
  }
});
