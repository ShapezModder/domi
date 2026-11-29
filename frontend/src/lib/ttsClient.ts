import { synthesizePublicInviteSpeech, synthesizeSpeech } from "./api";
let ttsWorker: Worker | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let ttsJobCounter = 0;
let activeRequestId = 0;
const pendingJobs = new Map<string, { resolve: (buf: ArrayBuffer) => void; reject: (err: Error) => void }>();
export function stripVoiceTags(text: string): string {
  return text.replace(/\[[a-zA-Z\s_-]{2,24}\]\s*/g, "").replace(/\s{2,}/g, " ").trim();
}
function ensureTtsWorker(): Worker | null {
  if (typeof window === "undefined") return null;
  if (!ttsWorker) {
    ttsWorker = new Worker(new URL("../workers/tts.worker.ts", import.meta.url));
    ttsWorker.onmessage = (event: MessageEvent) => {
      const data = event.data as { type: string; id?: string; buffer?: ArrayBuffer; error?: string };
      if (data.type === "audio" && data.id && data.buffer) {
        const job = pendingJobs.get(data.id);
        if (job) {
          pendingJobs.delete(data.id);
          job.resolve(data.buffer);
        }
        return;
      }
      if (data.type === "error" && data.id) {
        const job = pendingJobs.get(data.id);
        if (job) {
          pendingJobs.delete(data.id);
          job.reject(new Error(data.error || "TTS worker error"));
        }
      }
    };
  }
  return ttsWorker;
}
function synthesizeWithKokoro(text: string): Promise<Blob> {
  const worker = ensureTtsWorker();
  if (!worker) {
    return Promise.reject(new Error("TTS worker unavailable"));
  }
  const id = `tts-${++ttsJobCounter}`;
  return new Promise<Blob>((resolve, reject) => {
    pendingJobs.set(id, {
      resolve: (buf) => resolve(new Blob([buf], { type: "audio/wav" })),
      reject,
    });
    worker.postMessage({ type: "speak", id, text: stripVoiceTags(text) });
  });
}
export function stopMayaSpeaking(): void {
  activeRequestId += 1;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
function playAudioBlob(
  blob: Blob,
  requestId: number,
  onStart: () => void,
  onEnd: () => void
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (requestId !== activeRequestId) {
      resolve();
      return;
    }
    const url = URL.createObjectURL(blob);
    activeObjectUrl = url;
    const audio = new Audio(url);
    activeAudio = audio;
    const cleanup = () => {
      if (activeObjectUrl === url) {
        URL.revokeObjectURL(url);
        activeObjectUrl = null;
      }
      if (activeAudio === audio) {
        activeAudio = null;
      }
    };
    audio.onended = () => {
      cleanup();
      onEnd();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error("Audio playback error"));
    };
    audio
      .play()
      .then(() => {
        if (requestId === activeRequestId) {
          onStart();
        }
      })
      .catch((err) => {
        cleanup();
        reject(err instanceof Error ? err : new Error("Audio autoplay blocked"));
      });
  });
}
export async function speakMayaTurn(
  text: string,
  token: string | null,
  onStart: () => void,
  onEnd: () => void,
  onPreparing?: () => void,
  publicInviteToken?: string
): Promise<void> {
  stopMayaSpeaking();
  const requestId = activeRequestId;
  onPreparing?.();
  try {
    if (token || publicInviteToken) {
      const orpheusBlob = token
        ? await synthesizeSpeech(token, text)
        : await synthesizePublicInviteSpeech(publicInviteToken as string, text);
      if (requestId !== activeRequestId) return;
      await playAudioBlob(orpheusBlob, requestId, onStart, onEnd);
      return;
    }
  } catch {
  }
  try {
    const kokoroBlob = await synthesizeWithKokoro(text);
    if (requestId !== activeRequestId) return;
    await playAudioBlob(kokoroBlob, requestId, onStart, onEnd);
    return;
  } catch {
  }
  if (requestId !== activeRequestId) return;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    const utterance = new SpeechSynthesisUtterance(stripVoiceTags(text));
    utterance.rate = 0.92;
    utterance.onstart = () => {
      if (requestId === activeRequestId) onStart();
    };
    utterance.onend = () => {
      if (requestId === activeRequestId) onEnd();
    };
    utterance.onerror = () => {
      if (requestId === activeRequestId) onEnd();
    };
    onStart();
    window.speechSynthesis.speak(utterance);
  } else {
    onEnd();
  }
}
