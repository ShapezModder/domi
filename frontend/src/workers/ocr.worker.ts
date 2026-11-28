import init, { LiteParse, OcriaNano } from "@llamaindex/liteparse-wasm";
let wasmReady: Promise<unknown> | null = null;
let ocriaInstancePromise: Promise<OcriaNano> | null = null;
async function ensureWasm(): Promise<void> {
  if (!wasmReady) {
    wasmReady = init();
  }
  await wasmReady;
}
async function getOcriaNano(): Promise<OcriaNano> {
  if (!ocriaInstancePromise) {
    ocriaInstancePromise = OcriaNano.fromUrl({
      scripts: ["latin"],
      layout: true,
      verify: true,
    });
  }
  return ocriaInstancePromise;
}
self.addEventListener("message", async (event: MessageEvent) => {
  const { type, bytes } = event.data as { type: string; bytes?: ArrayBuffer };
  if (type !== "parse" || !bytes) return;
  try {
    self.postMessage({ type: "progress", status: "Initializing LiteParse WebAssembly..." });
    await ensureWasm();
    const uint8 = new Uint8Array(bytes);
    const probeParser = new LiteParse({ ocrEnabled: false, outputFormat: "markdown", maxPages: 4 });
    const complexity = await probeParser.isComplex(uint8);
    const needsOcr = complexity.some((page) => page.needsOcr);
    let result;
    if (needsOcr) {
      self.postMessage({ type: "progress", status: "Downloading & running OCRia-nano-1 on device..." });
      const ocria = await getOcriaNano();
      const ocrParser = LiteParse.withOcriaNano(
        { ocrEnabled: true, outputFormat: "markdown", maxPages: 4, quiet: true },
        ocria
      );
      result = await ocrParser.parse(uint8);
    } else {
      self.postMessage({ type: "progress", status: "Extracting structured resume layout locally..." });
      result = await probeParser.parse(uint8);
    }
    self.postMessage({ type: "result", text: result.text || "" });
  } catch (err) {
    self.postMessage({
      type: "error",
      error: err instanceof Error ? err.message : "Failed to parse resume locally",
    });
  }
});
