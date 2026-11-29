"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  detectEnvironmentViolations,
  getVisionModelError,
  InterviewProctorTracker,
  resetVisionModelCache,
  type LiveProctorTelemetry,
} from "@/lib/proctoringClient";
import { warmupStt } from "@/lib/sttClient";
interface PreInterviewGateProps {
  role: string;
  difficulty: string;
  totalQuestions: number;
  onEnterRoom: () => void;
  onLeave: () => void;
}
export function PreInterviewGate({
  role,
  difficulty,
  totalQuestions,
  onEnterRoom,
  onLeave,
}: PreInterviewGateProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<InterviewProctorTracker | null>(null);
  const [cameraOk, setCameraOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [visionReady, setVisionReady] = useState(false);
  const [visionError, setVisionError] = useState("");
  const [faceOk, setFaceOk] = useState(false);
  const [faceMessage, setFaceMessage] = useState("Loading OpenFace landmark & gaze model...");
  const [telemetry, setTelemetry] = useState<LiveProctorTelemetry | null>(null);
  const [envOk, setEnvOk] = useState(true);
  const [envMessage, setEnvMessage] = useState("Single display & clean viewport");
  const [fsError, setFsError] = useState("");
  const [starting, setStarting] = useState(false);
  const stopPreview = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);
  const bootVision = useCallback(async () => {
    setVisionError("");
    setFaceMessage("Loading OpenFace landmark & gaze model...");
    const tracker = trackerRef.current || new InterviewProctorTracker();
    trackerRef.current = tracker;
    const ready = await tracker.warmup();
    setVisionReady(ready);
    if (!ready) {
      const errMsg = getVisionModelError() || "Could not load vision model in browser.";
      setVisionError(errMsg);
      setFaceOk(false);
      setFaceMessage(errMsg);
    }
  }, []);
  useEffect(() => {
    let active = true;
    warmupStt();
    bootVision();
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.disablePictureInPicture = true;
          videoRef.current.srcObject = stream;
        }
        setCameraOk(stream.getVideoTracks().length > 0);
        setMicOk(stream.getAudioTracks().length > 0);
      } catch {
        if (!active) return;
        setCameraOk(false);
        setMicOk(false);
        setFaceOk(false);
        setFaceMessage("Allow camera and microphone access to verify your interview room.");
      }
    })();
    return () => {
      active = false;
      stopPreview();
    };
  }, [bootVision, stopPreview]);
  useEffect(() => {
    if (!cameraOk) return;
    const timer = window.setInterval(() => {
      const env = detectEnvironmentViolations();
      if (env.reasons.length > 0) {
        setEnvOk(false);
        setEnvMessage(env.reasons[0]);
      } else {
        setEnvOk(true);
        setEnvMessage("No overlay extensions, PiP, or secondary display active");
      }
      if (!trackerRef.current || !videoRef.current || !visionReady) return;
      const sample = trackerRef.current.inspectFrameForPreCheck(videoRef.current, overlayCanvasRef.current);
      setTelemetry(sample);
      setFaceOk(sample.aligned);
      setFaceMessage(sample.status);
      if (sample.lastError) {
        setVisionError(sample.lastError);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [cameraOk, visionReady]);
  const allChecksPassed = cameraOk && micOk && visionReady && faceOk && envOk;
  const handleStartFullscreen = async () => {
    setFsError("");
    setStarting(true);
    try {
      stopPreview();
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      onEnterRoom();
    } catch {
      setFsError("Fullscreen permission is required to enter the proctored room. Please allow fullscreen and try again.");
      setStarting(false);
    }
  };
  return (
    <div className="mx-auto max-w-4xl space-y-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent">Pre-Interview Security Check</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">
            Verify camera, face landmarks, mic & fullscreen environment
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {role} · <span className="capitalize">{difficulty}</span> · {totalQuestions} questions
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopPreview();
            onLeave();
          }}
          className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink-primary"
        >
          Back to dashboard
        </button>
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-line bg-surface lg:col-span-6">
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
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium backdrop-blur-sm ${
                  visionReady
                    ? "border-emerald-200 bg-surface/90 text-accent"
                    : visionError
                      ? "border-red-300 bg-red-50/95 text-status-fail"
                      : "border-line bg-surface/90 text-ink-secondary"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${visionReady ? "bg-status-pass" : visionError ? "bg-status-fail" : "animate-pulse bg-status-warn"}`} />
                {visionReady ? "OpenFace Landmarks ON" : visionError ? "Model Error" : "Loading Model..."}
              </span>
              {telemetry && visionReady && (
                <span className="rounded-full border border-line bg-surface/90 px-2.5 py-1 font-mono text-[11px] text-ink-primary backdrop-blur-sm">
                  Yaw {telemetry.yawDeg}° · {telemetry.gazeLabel} · {telemetry.faceCount} face
                </span>
              )}
            </div>
            <div className="absolute bottom-3 left-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-sm ${
                  faceOk
                    ? "border-emerald-200 bg-emerald-50/95 text-status-pass"
                    : "border-amber-200 bg-amber-50/95 text-status-warn"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${faceOk ? "bg-status-pass" : "bg-status-warn"}`} />
                {faceMessage}
              </span>
            </div>
          </div>
          <div className="border-t border-line bg-inset/60 p-4 text-xs leading-relaxed text-ink-secondary">
            Green dots track your jawline, eyes, and iris pupils directly in your browser. Keep only your face centered with no phones or notes visible.
          </div>
        </div>
        <div className="space-y-3 lg:col-span-6">
          <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-inset/50 px-3.5 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-ink-primary">1. Camera, Eye Gaze & Landmarks</p>
                <p className="mt-0.5 text-ink-secondary">{faceMessage}</p>
              </div>
              {visionError ? (
                <button
                  type="button"
                  onClick={() => {
                    resetVisionModelCache();
                    bootVision();
                  }}
                  className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 font-semibold text-status-fail"
                >
                  Retry
                </button>
              ) : (
                <span className={`font-mono font-semibold ${faceOk && visionReady ? "text-status-pass" : "text-status-warn"}`}>
                  {faceOk && visionReady ? "READY" : "CHECK"}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-inset/50 px-3.5 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-ink-primary">2. Microphone & Voice Engine</p>
                <p className="mt-0.5 text-ink-secondary">
                  {micOk ? "Audio stream active & Whisper STT warmed up" : "Waiting for microphone permission"}
                </p>
              </div>
              <span className={`font-mono font-semibold ${micOk ? "text-status-pass" : "text-status-warn"}`}>
                {micOk ? "READY" : "WAIT"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-inset/50 px-3.5 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-ink-primary">3. Display, PiP & Overlay Guard</p>
                <p className="mt-0.5 text-ink-secondary">{envMessage}</p>
              </div>
              <span className={`font-mono font-semibold ${envOk ? "text-status-pass" : "text-status-fail"}`}>
                {envOk ? "CLEAN" : "BLOCKED"}
              </span>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-accent-tint/50 p-4 text-xs leading-relaxed text-ink-primary">
            <p className="font-semibold text-accent">4. Fullscreen &amp; Screen-Focus Monitoring</p>
            <p className="mt-1 text-ink-secondary">
              The interview stays in fullscreen mode while tracking eye gaze, head orientation, and active windows. Look directly into the screen and avoid external devices, overlays, or switching away. When off-screen focus is detected, an on-screen guidance prompt appears and a camera snapshot is saved to your session review column.
            </p>
          </div>
          {fsError && (
            <p role="alert" className="text-xs font-medium text-status-fail">
              {fsError}
            </p>
          )}
          <button
            type="button"
            disabled={!allChecksPassed || starting}
            onClick={handleStartFullscreen}
            className="fy-primary h-11 w-full rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
          >
            {starting
              ? "Entering fullscreen room..."
              : allChecksPassed
                ? "Enter Fullscreen & Start Interview"
                : "Complete all checks above to continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
