"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeSpeechMetrics } from "@/lib/speechMetrics";
import {
  detectEnvironmentViolations,
  emptyProctorSnapshot,
  InterviewProctorTracker,
} from "@/lib/proctoringClient";
import { getSttState, subscribeSttState, transcribeAudio, warmupStt, type SttStatus } from "@/lib/sttClient";
import type { ProctorEventItem, ProctorSnapshot, SpeechMetrics } from "@/lib/types";
interface CameraMicRecorderProps {
  disabled: boolean;
  proctorPaused?: boolean;
  initialStrikes?: number;
  interviewerSpeaking: boolean;
  interviewerPhase?: "idle" | "preparing_voice" | "speaking";
  turnKey: string;
  turnIndex?: number;
  onProctorBatch?: (events: ProctorEventItem[], snapshot: ProctorSnapshot) => Promise<void> | void;
  onViolationState?: (state: {
    strikeCount: number;
    caughtCheating: boolean;
    latestWarning: string;
    latestGuidance: string;
    latestEventType: string;
    needsAttention: boolean;
    inFullscreen: boolean;
  }) => void;
  onSubmitAnswer: (
    transcript: string,
    metrics: SpeechMetrics,
    proctoringSnapshot: ProctorSnapshot
  ) => Promise<void>;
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
export function CameraMicRecorder({
  disabled,
  proctorPaused = false,
  initialStrikes = 0,
  interviewerSpeaking,
  interviewerPhase = "idle",
  turnKey,
  turnIndex = 0,
  onProctorBatch,
  onViolationState,
  onSubmitAnswer,
}: CameraMicRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(48000);
  const recordingStartRef = useRef<number>(0);
  const silenceStartRef = useRef<number | null>(null);
  const speakingMsRef = useRef<number>(0);
  const hasSpokenRef = useRef<boolean>(false);
  const autoSubmitPendingRef = useRef<boolean>(false);
  const shortPausesRef = useRef<number>(0);
  const longPausesRef = useRef<number>(0);
  const rmsSamplesRef = useRef<number[]>([]);
  const proctorRef = useRef<InterviewProctorTracker | null>(null);
  const turnIndexRef = useRef(turnIndex);
  turnIndexRef.current = turnIndex;
  const onProctorBatchRef = useRef(onProctorBatch);
  onProctorBatchRef.current = onProctorBatch;
  const onViolationStateRef = useRef(onViolationState);
  onViolationStateRef.current = onViolationState;
  const proctorPausedRef = useRef(proctorPaused);
  proctorPausedRef.current = proctorPaused;
  const lastReportedStrikesRef = useRef(initialStrikes);
  const lastAlignedRef = useRef(true);
  const initialStrikesRef = useRef(initialStrikes);
  initialStrikesRef.current = initialStrikes;
  const onSubmitAnswerRef = useRef(onSubmitAnswer);
  onSubmitAnswerRef.current = onSubmitAnswer;
  const [proctorStatus, setProctorStatus] = useState("Loading vision model...");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [sttStatus, setSttStatus] = useState<SttStatus>(() => getSttState().status);
  const [recording, setRecording] = useState(false);
  const [micPaused, setMicPaused] = useState(false);
  const [finishingSilence, setFinishingSilence] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [inputMode, setInputMode] = useState<"voice" | "text">("voice");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const stopAudioPipeline = useCallback(() => {
    setRecording(false);
    setFinishingSilence(false);
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);
  const submitPreparedAnswer = useCallback(async (textToSubmit: string, mode: "voice" | "text") => {
    const cleaned = textToSubmit.trim();
    if (cleaned.length < 10) {
      setErrorMsg("Could not catch enough words. Please speak a little louder or type your response.");
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const elapsed = recordingStartRef.current > 0 ? (Date.now() - recordingStartRef.current) / 1000 : 1;
      const durationSec = Math.max(elapsed, speakingMsRef.current / 1000, 1);
      const speakingSec = Math.max(speakingMsRef.current / 1000, mode === "text" ? 0 : durationSec * 0.75);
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
        mode
      );
      if (proctorRef.current) {
        const pending = proctorRef.current.drainEvents();
        const latestSnap = proctorRef.current.getSnapshot();
        if (pending.length > 0 && onProctorBatchRef.current) {
          await Promise.resolve(onProctorBatchRef.current(pending, latestSnap)).catch(() => {
            proctorRef.current?.requeueEvents(pending);
          });
        }
      }
      const snapshot = proctorRef.current ? proctorRef.current.getSnapshot() : emptyProctorSnapshot();
      await onSubmitAnswerRef.current(cleaned, metrics, snapshot);
      setTranscript("");
      setElapsedSec(0);
      speakingMsRef.current = 0;
      shortPausesRef.current = 0;
      longPausesRef.current = 0;
      hasSpokenRef.current = false;
      rmsSamplesRef.current = [];
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit answer");
    } finally {
      setSubmitting(false);
    }
  }, []);
  const processAndSubmitAudio = useCallback(async () => {
    if (chunksRef.current.length === 0) {
      autoSubmitPendingRef.current = false;
      return;
    }
    const totalLen = chunksRef.current.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of chunksRef.current) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    chunksRef.current = [];
    const resampled = resampleTo16k(merged, sampleRateRef.current);
    setTranscribing(true);
    try {
      const text = await transcribeAudio(resampled);
      setTranscribing(false);
      autoSubmitPendingRef.current = false;
      if (text.length >= 10) {
        setTranscript(text);
        await submitPreparedAnswer(text, "voice");
      } else {
        setErrorMsg("Didn't catch that clearly—listening again.");
      }
    } catch (err) {
      setTranscribing(false);
      autoSubmitPendingRef.current = false;
      setErrorMsg(err instanceof Error ? err.message : "Transcription error");
    }
  }, [submitPreparedAnswer]);
  const startListening = useCallback(() => {
    if (
      recording ||
      disabled ||
      submitting ||
      transcribing ||
      interviewerSpeaking ||
      micPaused ||
      inputMode !== "voice" ||
      !streamRef.current
    ) {
      return;
    }
    const audioTracks = streamRef.current.getAudioTracks();
    if (audioTracks.length === 0) {
      setErrorMsg("No microphone track detected.");
      return;
    }
    setErrorMsg("");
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
    hasSpokenRef.current = false;
    autoSubmitPendingRef.current = false;
    shortPausesRef.current = 0;
    longPausesRef.current = 0;
    rmsSamplesRef.current = [];
    setElapsedSec(0);
    setFinishingSilence(false);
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
      if (rms >= 0.016) {
        speakingMsRef.current += frameMs;
        if (speakingMsRef.current >= 500) {
          hasSpokenRef.current = true;
        }
        if (silenceStartRef.current !== null) {
          const pauseMs = now - silenceStartRef.current;
          if (pauseMs >= 2000) {
            longPausesRef.current += 1;
          } else if (pauseMs >= 800) {
            shortPausesRef.current += 1;
          }
          silenceStartRef.current = null;
          setFinishingSilence(false);
        }
      } else {
        if (silenceStartRef.current === null) {
          silenceStartRef.current = now;
        }
        const silentMs = now - silenceStartRef.current;
        if (hasSpokenRef.current && silentMs >= 1300) {
          setFinishingSilence(true);
        }
        if (hasSpokenRef.current && silentMs >= 2700 && !autoSubmitPendingRef.current) {
          autoSubmitPendingRef.current = true;
          stopAudioPipeline();
          processAndSubmitAudio();
        }
      }
    };
    source.connect(processor);
    processor.connect(ctx.destination);
    setRecording(true);
  }, [
    recording,
    disabled,
    submitting,
    transcribing,
    interviewerSpeaking,
    micPaused,
    inputMode,
    stopAudioPipeline,
    processAndSubmitAudio,
  ]);
  useEffect(() => {
    let mounted = true;
    warmupStt();
    const unsubscribe = subscribeSttState((state) => {
      if (!mounted) return;
      setSttStatus(state.status);
    });
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!mounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          proctorRef.current?.attachVideo(videoRef.current);
        }
        setCameraReady(true);
      } catch {
        if (!mounted) return;
        setCameraReady(false);
        setCameraError("Camera or microphone permission is unavailable. You can type your response below.");
        setInputMode("text");
      }
    })();
    return () => {
      mounted = false;
      unsubscribe();
      stopAudioPipeline();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [stopAudioPipeline]);
  useEffect(() => {
    if (
      cameraReady &&
      inputMode === "voice" &&
      !interviewerSpeaking &&
      !disabled &&
      !submitting &&
      !transcribing &&
      !micPaused &&
      !recording &&
      sttStatus !== "loading"
    ) {
      const timer = window.setTimeout(() => {
        startListening();
      }, 200);
      return () => window.clearTimeout(timer);
    }
  }, [
    turnKey,
    cameraReady,
    inputMode,
    interviewerSpeaking,
    disabled,
    submitting,
    transcribing,
    micPaused,
    recording,
    sttStatus,
    startListening,
  ]);
  useEffect(() => {
    const tracker = new InterviewProctorTracker();
    tracker.seedStrikeCount(initialStrikesRef.current);
    if (videoRef.current) {
      tracker.attachVideo(videoRef.current);
    }
    proctorRef.current = tracker;
    let active = true;
    const bootGraceUntil = Date.now() + 1400;
    tracker.warmup().then(() => {
      if (active) setProctorStatus(tracker.getStatus());
    });
    const emitViolationUpdate = (needsAttention = true) => {
      const snap = tracker.getSnapshot();
      const inFs = Boolean(document.fullscreenElement);
      onViolationStateRef.current?.({
        strikeCount: snap.strike_count,
        caughtCheating: snap.caught_cheating,
        latestWarning: tracker.getLatestWarning(),
        latestGuidance: tracker.getLatestGuidance(),
        latestEventType: tracker.getLatestEventType(),
        needsAttention,
        inFullscreen: inFs,
      });
      if (snap.strike_count > lastReportedStrikesRef.current) {
        lastReportedStrikesRef.current = snap.strike_count;
        const events = tracker.drainEvents();
        if (events.length > 0 || snap.caught_cheating) {
          Promise.resolve(onProctorBatchRef.current?.(events, snap)).catch(() => {
            tracker.requeueEvents(events);
          });
        }
      }
    };
    const flushBatch = () => {
      const events = tracker.drainEvents();
      const snapshot = tracker.getSnapshot();
      if (events.length === 0 && snapshot.frames_analyzed === 0) return;
      Promise.resolve(onProctorBatchRef.current?.(events, snapshot)).catch(() => {
        tracker.requeueEvents(events);
      });
    };
    const handleVisibility = () => {
      if (proctorPausedRef.current || Date.now() < bootGraceUntil) return;
      if (document.hidden) {
        tracker.recordTabSwitch(turnIndexRef.current, "Switched browser tab during live interview");
        emitViolationUpdate(true);
      }
    };
    const handleBlur = () => {
      if (proctorPausedRef.current || Date.now() < bootGraceUntil) return;
      tracker.recordTabSwitch(turnIndexRef.current, "Window lost focus during live interview");
      emitViolationUpdate(true);
    };
    const handleFullscreenChange = () => {
      const inFs = Boolean(document.fullscreenElement);
      if (!proctorPausedRef.current && Date.now() >= bootGraceUntil && !inFs) {
        tracker.recordFullscreenExit(turnIndexRef.current);
        emitViolationUpdate(true);
      } else {
        onViolationStateRef.current?.({
          strikeCount: tracker.getSnapshot().strike_count,
          caughtCheating: tracker.getSnapshot().caught_cheating,
          latestWarning: tracker.getLatestWarning(),
          latestGuidance: tracker.getLatestGuidance(),
          latestEventType: tracker.getLatestEventType(),
          needsAttention: false,
          inFullscreen: inFs,
        });
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (proctorPausedRef.current) return;
      const key = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === "i" || key === "j" || key === "c")) ||
        ((e.ctrlKey || e.metaKey) && key === "u")
      ) {
        e.preventDefault();
        tracker.recordScreenOverlay(turnIndexRef.current, "Blocked developer tools / inspect shortcut");
        emitViolationUpdate(true);
      }
    };
    const handleContextMenu = (e: MouseEvent) => {
      if (!proctorPausedRef.current) e.preventDefault();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("contextmenu", handleContextMenu);
    const syncTimer = window.setInterval(flushBatch, 4000);
    return () => {
      active = false;
      window.clearInterval(syncTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("contextmenu", handleContextMenu);
      flushBatch();
    };
  }, []);
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.disablePictureInPicture = true;
    const handleEnterPip = () => {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      }
      if (!proctorRef.current || proctorPausedRef.current) return;
      proctorRef.current.recordScreenOverlay(turnIndexRef.current, "Attempted Picture-in-Picture / screen-on-screen overlay");
      const snap = proctorRef.current.getSnapshot();
      if (snap.strike_count > lastReportedStrikesRef.current) {
        lastReportedStrikesRef.current = snap.strike_count;
        const events = proctorRef.current.drainEvents();
        if (events.length > 0 || snap.caught_cheating) {
          Promise.resolve(onProctorBatchRef.current?.(events, snap)).catch(() => {
            proctorRef.current?.requeueEvents(events);
          });
        }
      }
      onViolationStateRef.current?.({
        strikeCount: snap.strike_count,
        caughtCheating: snap.caught_cheating,
        latestWarning: proctorRef.current.getLatestWarning(),
        latestGuidance: proctorRef.current.getLatestGuidance(),
        latestEventType: proctorRef.current.getLatestEventType(),
        needsAttention: true,
        inFullscreen: Boolean(document.fullscreenElement),
      });
    };
    vid.addEventListener("enterpictureinpicture", handleEnterPip);
    return () => vid.removeEventListener("enterpictureinpicture", handleEnterPip);
  }, []);
  useEffect(() => {
    if (!cameraReady || proctorPaused) return;
    const visionTimer = window.setInterval(() => {
      if (!proctorRef.current || !videoRef.current) return;
      const nextTelemetry = proctorRef.current.analyzeVideoFrame(
        videoRef.current,
        turnIndexRef.current,
        overlayCanvasRef.current
      );
      setProctorStatus((prev) => (prev === nextTelemetry.status ? prev : nextTelemetry.status));
      const env = detectEnvironmentViolations();
      if (env.reasons.length > 0) {
        if (env.pipActive && document.pictureInPictureElement) {
          document.exitPictureInPicture().catch(() => {});
        }
        proctorRef.current.recordScreenOverlay(turnIndexRef.current, env.reasons[0]);
      }
      const snap = proctorRef.current.getSnapshot();
      const strikeTriggered = snap.strike_count > lastReportedStrikesRef.current;
      const alignmentChanged = nextTelemetry.aligned !== lastAlignedRef.current;
      lastAlignedRef.current = nextTelemetry.aligned;
      if (strikeTriggered) {
        lastReportedStrikesRef.current = snap.strike_count;
        const events = proctorRef.current.drainEvents();
        if (events.length > 0 || snap.caught_cheating) {
          Promise.resolve(onProctorBatchRef.current?.(events, snap)).catch(() => {
            proctorRef.current?.requeueEvents(events);
          });
        }
      }
      if (strikeTriggered || alignmentChanged) {
        onViolationStateRef.current?.({
          strikeCount: snap.strike_count,
          caughtCheating: snap.caught_cheating,
          latestWarning: proctorRef.current.getLatestWarning(),
          latestGuidance: proctorRef.current.getLatestGuidance(),
          latestEventType: proctorRef.current.getLatestEventType(),
          needsAttention: strikeTriggered || !nextTelemetry.aligned,
          inFullscreen: Boolean(document.fullscreenElement),
        });
      }
    }, 250);
    return () => window.clearInterval(visionTimer);
  }, [cameraReady, proctorPaused]);
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - recordingStartRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [recording]);
  const handleSendNow = () => {
    if (inputMode === "text") {
      submitPreparedAnswer(transcript, "text");
      return;
    }
    if (recording && chunksRef.current.length > 0) {
      autoSubmitPendingRef.current = true;
      stopAudioPipeline();
      processAndSubmitAudio();
      return;
    }
    submitPreparedAnswer(transcript, "voice");
  };
  const isProcessing = finishingSilence || transcribing || submitting;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="relative aspect-video w-full bg-inset">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            disablePictureInPicture
            className="h-full w-full -scale-x-100 object-cover"
          />
          <canvas
            ref={overlayCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100"
          />
          {!cameraReady && (
            <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-ink-secondary">
              {cameraError || ""}
            </div>
          )}
          {cameraReady && (
            <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm ${
                  proctorStatus.includes("error") || proctorStatus.includes("unavailable")
                    ? "border-red-300 bg-red-50/95 text-status-fail"
                    : "border-line bg-surface/90 text-ink-primary"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    proctorStatus.includes("error") || proctorStatus.includes("unavailable")
                      ? "bg-status-fail"
                      : "bg-status-pass"
                  }`}
                />
                <span>
                  {proctorStatus.includes("error") || proctorStatus.includes("unavailable")
                    ? proctorStatus
                    : "Focus Landmarks Active"}
                </span>
              </div>
            </div>
          )}
          <div className="absolute bottom-3 left-3 flex items-center gap-2">
            {isProcessing || interviewerPhase !== "idle" || interviewerSpeaking ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/95 px-3 py-1.5 text-xs font-medium text-ink-primary"
              >
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent [animation-delay:300ms]" />
                </span>
                <span>
                  {transcribing
                    ? "Transcribing voice — please wait"
                    : submitting
                      ? "Sending to model — please wait"
                      : interviewerPhase === "preparing_voice"
                        ? "Preparing interviewer voice — please wait"
                        : interviewerSpeaking
                          ? "Interviewer speaking"
                          : "Finalizing response"}
                </span>
              </div>
            ) : recording ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/95 px-3 py-1.5 font-mono text-xs text-ink-primary">
                <span className="h-2 w-2 rounded-full bg-status-pass" />
                <span>{elapsedSec}s</span>
              </div>
            ) : null}
          </div>
        </div>
        {(transcribing ||
          submitting ||
          interviewerPhase !== "idle" ||
          interviewerSpeaking ||
          finishingSilence ||
          recording ||
          micPaused ||
          (inputMode === "voice" && sttStatus === "loading")) && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2.5 border-t border-line px-4 py-2.5 text-xs ${
              transcribing || submitting || interviewerPhase === "preparing_voice"
                ? "bg-accent-tint/60 text-accent font-medium"
                : "bg-inset/50 text-ink-secondary"
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                transcribing || submitting || interviewerPhase === "preparing_voice"
                  ? "animate-pulse bg-accent"
                  : interviewerSpeaking
                    ? "animate-pulse bg-status-pass"
                    : recording
                      ? "bg-status-pass"
                      : "bg-ink-muted"
              }`}
            />
            <span>
              {transcribing
                ? "Transcribing your voice response — please wait a moment..."
                : submitting
                  ? "Sending your response to the AI model & preparing the next question — please wait..."
                  : interviewerPhase === "preparing_voice"
                    ? "Generating interviewer voice — please wait a moment before speaking..."
                    : interviewerSpeaking
                      ? "Interviewer is asking the question — please listen, your mic opens automatically afterward."
                      : finishingSilence
                        ? "Pause detected — preparing to send your answer..."
                        : recording
                          ? "Listening to your answer — speak clearly, or click Send answer when finished."
                          : micPaused
                            ? "Microphone paused — click Resume mic when ready."
                            : "Loading voice recognition — please wait a moment, or switch to Type instead."}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {inputMode === "voice" && cameraReady && (
              <button
                type="button"
                onClick={() => {
                  if (micPaused) {
                    setMicPaused(false);
                  } else {
                    setMicPaused(true);
                    stopAudioPipeline();
                  }
                }}
                className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-inset"
              >
                {micPaused ? "Resume mic" : "Pause mic"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (inputMode === "voice") {
                  stopAudioPipeline();
                  setInputMode("text");
                } else {
                  setInputMode("voice");
                  setMicPaused(false);
                }
              }}
              className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary"
            >
              {inputMode === "voice" ? "Type instead" : "Switch to voice"}
            </button>
          </div>
          <button
            type="button"
            disabled={disabled || submitting || transcribing || interviewerSpeaking}
            onClick={handleSendNow}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {transcribing ? "Transcribing..." : submitting ? "Sending to model..." : "Send answer"}
          </button>
        </div>
      </div>
      {(inputMode === "text" || transcript || errorMsg) && (
        <div className="rounded-xl border border-line bg-surface p-4">
          <label htmlFor="answer-transcript" className="block text-xs font-medium text-ink-secondary">
            {inputMode === "text" ? "Type your response" : "Latest captured response"}
          </label>
          <textarea
            id="answer-transcript"
            rows={4}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData?.getData("text") || "";
              if (pasted.trim().length > 0 && proctorRef.current) {
                proctorRef.current.recordClipboardPaste(turnIndexRef.current, pasted.length);
                const snap = proctorRef.current.getSnapshot();
                if (snap.strike_count > lastReportedStrikesRef.current) {
                  lastReportedStrikesRef.current = snap.strike_count;
                  const events = proctorRef.current.drainEvents();
                  if (events.length > 0 || snap.caught_cheating) {
                    Promise.resolve(onProctorBatchRef.current?.(events, snap)).catch(() => {
                      proctorRef.current?.requeueEvents(events);
                    });
                  }
                }
                onViolationStateRef.current?.({
                  strikeCount: snap.strike_count,
                  caughtCheating: snap.caught_cheating,
                  latestWarning: proctorRef.current.getLatestWarning(),
                  latestGuidance: proctorRef.current.getLatestGuidance(),
                  latestEventType: proctorRef.current.getLatestEventType(),
                  needsAttention: true,
                  inFullscreen: Boolean(document.fullscreenElement),
                });
              }
            }}
            disabled={disabled || submitting}
            placeholder="Type your response here and click Send answer now..."
            className="mt-2 w-full rounded-lg border border-line bg-inset/50 p-3 text-sm leading-relaxed text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
          />
          {errorMsg && (
            <p role="alert" className="mt-2 text-xs font-medium text-status-fail">
              {errorMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
