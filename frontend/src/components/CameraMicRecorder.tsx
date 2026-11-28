"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeSpeechMetrics } from "@/lib/speechMetrics";
import type { SpeechMetrics } from "@/lib/types";
interface CameraMicRecorderProps {
  disabled: boolean;
  onSubmitAnswer: (transcript: string, metrics: SpeechMetrics) => Promise<void>;
}
function resampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.floor(input.length / ratio);
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
    }
    result[i] = sum / Math.max(1, end - start);
  }
  return result;
}
export function CameraMicRecorder({ disabled, onSubmitAnswer }: CameraMicRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(48000);
  const recordingStartRef = useRef<number>(0);
  const silenceStartRef = useRef<number | null>(null);
  const speakingMsRef = useRef<number>(0);
  const shortPausesRef = useRef<number>(0);
  const longPausesRef = useRef<number>(0);
  const rmsSamplesRef = useRef<number[]>([]);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [sttStatus, setSttStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [sttModelLabel, setSttModelLabel] = useState("");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [inputMode, setInputMode] = useState<"voice" | "text">("voice");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveWpm, setLiveWpm] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const startMedia = useCallback(async () => {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraReady(true);
    } catch {
      setCameraReady(false);
      setCameraError("Camera or microphone permission is unavailable. You can still type your response below.");
      setInputMode("text");
    }
  }, []);
  useEffect(() => {
    startMedia();
    const worker = new Worker(new URL("../workers/stt.worker.ts", import.meta.url));
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as { type: string; status?: string; modelId?: string; text?: string; error?: string };
      if (data.type === "status") {
        if (data.status === "loading") setSttStatus("loading");
        if (data.status === "ready") {
          setSttStatus("ready");
          if (data.modelId) setSttModelLabel(data.modelId.split("/").pop() || "on-device");
        }
      } else if (data.type === "transcript") {
        setTranscribing(false);
        const text = (data.text || "").trim();
        if (text) {
          setTranscript((prev) => (prev ? `${prev} ${text}` : text));
        }
      } else if (data.type === "error") {
        setTranscribing(false);
        setSttStatus("error");
        setErrorMsg(data.error || "On-device speech recognition error");
      }
    };
    worker.postMessage({ type: "warmup" });
    return () => {
      worker.terminate();
      if (processorRef.current) {
        processorRef.current.disconnect();
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [startMedia]);
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const sec = Math.floor((Date.now() - recordingStartRef.current) / 1000);
      setElapsedSec(sec);
    }, 500);
    return () => window.clearInterval(timer);
  }, [recording]);
  const flushAudioToWorker = useCallback(() => {
    if (chunksRef.current.length === 0 || !workerRef.current) return;
    const totalLen = chunksRef.current.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < sampleRateRef.current * 0.4) {
      chunksRef.current = [];
      return;
    }
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of chunksRef.current) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    chunksRef.current = [];
    const resampled = resampleTo16k(merged, sampleRateRef.current);
    setTranscribing(true);
    workerRef.current.postMessage({ type: "transcribe", audio: resampled }, [resampled.buffer]);
  }, []);
  const startRecording = async () => {
    setErrorMsg("");
    if (!streamRef.current) {
      await startMedia();
    }
    if (!streamRef.current) return;
    const audioTracks = streamRef.current.getAudioTracks();
    if (audioTracks.length === 0) {
      setErrorMsg("No microphone track detected.");
      return;
    }
    const ctx = new AudioContext();
    audioCtxRef.current = ctx;
    sampleRateRef.current = ctx.sampleRate;
    const source = ctx.createMediaStreamSource(new MediaStream(audioTracks));
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;
    chunksRef.current = [];
    recordingStartRef.current = Date.now();
    silenceStartRef.current = null;
    speakingMsRef.current = 0;
    shortPausesRef.current = 0;
    longPausesRef.current = 0;
    rmsSamplesRef.current = [];
    setElapsedSec(0);
    setInputMode("voice");
    processor.onaudioprocess = (ev) => {
      const inputData = ev.inputBuffer.getChannelData(0);
      chunksRef.current.push(new Float32Array(inputData));
      let sumSq = 0;
      for (let i = 0; i < inputData.length; i++) {
        sumSq += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sumSq / inputData.length);
      rmsSamplesRef.current.push(rms);
      const frameMs = (inputData.length / ctx.sampleRate) * 1000;
      const now = Date.now();
      if (rms >= 0.015) {
        speakingMsRef.current += frameMs;
        if (silenceStartRef.current !== null) {
          const pauseMs = now - silenceStartRef.current;
          if (pauseMs >= 2000) {
            longPausesRef.current += 1;
          } else if (pauseMs >= 800) {
            shortPausesRef.current += 1;
          }
          silenceStartRef.current = null;
        }
      } else if (silenceStartRef.current === null) {
        silenceStartRef.current = now;
      }
    };
    source.connect(processor);
    processor.connect(ctx.destination);
    setRecording(true);
  };
  const stopRecording = () => {
    if (!recording) return;
    setRecording(false);
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    flushAudioToWorker();
  };
  useEffect(() => {
    const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
    const mins = Math.max(speakingMsRef.current / 60000, elapsedSec / 60, 0.08);
    setLiveWpm(words > 0 ? Math.min(350, Math.round(words / mins)) : 0);
  }, [transcript, elapsedSec]);
  const handleSubmit = async () => {
    if (recording) {
      stopRecording();
      return;
    }
    const cleaned = transcript.trim();
    if (cleaned.length < 10) {
      setErrorMsg("Please record or type at least a sentence before submitting.");
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const durationSec = Math.max(elapsedSec, speakingMsRef.current / 1000, 1);
      const speakingSec = Math.max(speakingMsRef.current / 1000, inputMode === "text" ? 0 : durationSec * 0.75);
      const meanRms =
        rmsSamplesRef.current.length > 0
          ? rmsSamplesRef.current.reduce((a, b) => a + b, 0) / rmsSamplesRef.current.length
          : 0.05;
      const variance =
        rmsSamplesRef.current.length > 0
          ? rmsSamplesRef.current.reduce((a, b) => a + (b - meanRms) ** 2, 0) / rmsSamplesRef.current.length
          : 0.001;
      const stability = Math.max(0.2, Math.min(1, 1 - Math.sqrt(variance) * 4));
      const metrics = analyzeSpeechMetrics(
        cleaned,
        {
          durationSeconds: durationSec,
          speakingSeconds: speakingSec,
          shortPauses: shortPausesRef.current,
          longPauses: longPausesRef.current,
          volumeStabilityScore: stability,
        },
        inputMode
      );
      await onSubmitAnswer(cleaned, metrics);
      setTranscript("");
      setElapsedSec(0);
      speakingMsRef.current = 0;
      shortPausesRef.current = 0;
      longPausesRef.current = 0;
      rmsSamplesRef.current = [];
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit answer");
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="relative aspect-video w-full bg-inset">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="h-full w-full -scale-x-100 object-cover"
          />
          {!cameraReady && (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-ink-secondary">
              {cameraError || "Initializing camera preview..."}
            </div>
          )}
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md border border-line bg-surface/95 px-2.5 py-1 text-xs font-medium text-ink-primary">
              {recording ? `Recording · ${elapsedSec}s` : cameraReady ? "Camera local only" : "Audio/Text mode"}
            </span>
            <span className="rounded-md border border-line bg-surface/95 px-2.5 py-1 font-mono text-xs text-ink-secondary">
              {sttStatus === "ready"
                ? `STT ready (${sttModelLabel || "local"})`
                : sttStatus === "loading"
                ? "Loading on-device STT..."
                : sttStatus === "error"
                ? "STT fallback mode"
                : "Preparing STT..."}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="flex items-center gap-2">
            {!recording ? (
              <button
                type="button"
                disabled={disabled || submitting || !cameraReady}
                onClick={startRecording}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                Start speaking
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="rounded-lg bg-status-fail px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                Stop & transcribe
              </button>
            )}
            <button
              type="button"
              onClick={() => setInputMode((m) => (m === "voice" ? "text" : "voice"))}
              className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            >
              {inputMode === "voice" ? "Switch to typing" : "Use voice"}
            </button>
          </div>
          {liveWpm > 0 && (
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-ink-secondary">
              <span>{liveWpm} WPM</span>
              <span>{shortPausesRef.current + longPausesRef.current} pauses</span>
            </div>
          )}
        </div>
      </div>
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="answer-transcript" className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
            {transcribing ? "Transcribing locally on your device..." : "Your response transcript"}
          </label>
          {transcript && (
            <button
              type="button"
              onClick={() => setTranscript("")}
              className="text-xs text-ink-muted hover:text-ink-primary"
            >
              Clear
            </button>
          )}
        </div>
        <textarea
          id="answer-transcript"
          rows={5}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          disabled={disabled || submitting}
          placeholder={
            inputMode === "voice"
              ? "Click 'Start speaking' to answer on camera. Your local speech model will transcribe your answer here for review."
              : "Type your answer here..."
          }
          className="mt-2 w-full rounded-lg border border-line bg-inset/50 p-3 text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
        />
        {errorMsg && (
          <p role="alert" className="mt-2 text-xs font-medium text-status-fail">
            {errorMsg}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-ink-muted">
            {transcript.trim().length} characters
          </span>
          <button
            type="button"
            disabled={disabled || submitting || transcribing || recording}
            onClick={handleSubmit}
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Evaluating answer..." : "Submit answer"}
          </button>
        </div>
      </div>
    </div>
  );
}
