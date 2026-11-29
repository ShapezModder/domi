import { FaceLandmarker, FilesetResolver, ObjectDetector, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { OpenFaceFrameMetrics, ProctorEventItem, ProctorSnapshot } from "./types";
const VISION_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const OBJECT_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite";
const SUSPICIOUS_DEVICE_LABELS = new Set(["cell phone", "laptop", "tablet", "tv", "book", "remote"]);
const MAX_CAPTURES_PER_SESSION = 12;
const MIN_CAPTURE_GAP_MS = 2500;
const TARGET_SNAPSHOT_BYTES = 22000;
const HARD_MAX_SNAPSHOT_BYTES = 32000;
const OVAL_AND_CONTOUR_POINTS = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
  70, 63, 105, 66, 107, 300, 293, 334, 296, 336,
  168, 6, 197, 195, 5, 4, 1, 19, 94, 2,
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 40, 39, 37, 0, 267, 269, 270, 409,
];
const LEFT_EYE_POINTS = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE_POINTS = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
const LEFT_IRIS_POINTS = [468, 469, 470, 471, 472];
const RIGHT_IRIS_POINTS = [473, 474, 475, 476, 477];
interface VisionEngine {
  faceLandmarker: FaceLandmarker;
  objectDetector: ObjectDetector | null;
}
export interface EnvironmentCheckResult {
  multiMonitor: boolean;
  pipActive: boolean;
  overlayExtension: boolean;
  reasons: string[];
}
export interface LiveProctorTelemetry {
  modelReady: boolean;
  faceCount: number;
  aligned: boolean;
  yawDeg: number;
  pitchDeg: number;
  gazeX: number;
  gazeY: number;
  gazeLabel: string;
  detectedDevices: string[];
  status: string;
  strikeCount: number;
  caughtCheating: boolean;
  latestWarning: string;
  latestGuidance: string;
  latestEventType: string;
  lastError: string;
}
let enginePromise: Promise<VisionEngine | null> | null = null;
let lastEngineError = "";
let consoleFilterRefCount = 0;
let originalConsoleError: typeof console.error | null = null;
let lastFaceTimestampMs = 0;
let lastObjTimestampMs = 0;
function nextMonotonicTimestamp(prev: number): number {
  const now = Math.floor(performance.now());
  return now > prev ? now : prev + 1;
}
function isBenignTfliteLog(args: unknown[]): boolean {
  const joined = args.map((a) => String(a ?? "")).join(" ");
  return (
    joined.includes("Created TensorFlow Lite XNNPACK delegate") ||
    joined.includes("absl::InitializeLog") ||
    joined.startsWith("INFO: Created TensorFlow Lite")
  );
}
export function acquireTfliteConsoleFilter(): () => void {
  if (typeof window === "undefined") return () => {};
  if (consoleFilterRefCount === 0) {
    originalConsoleError = console.error;
    console.error = (...args: unknown[]) => {
      if (isBenignTfliteLog(args)) {
        return;
      }
      originalConsoleError?.apply(console, args);
    };
  }
  consoleFilterRefCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    consoleFilterRefCount = Math.max(0, consoleFilterRefCount - 1);
    if (consoleFilterRefCount === 0 && originalConsoleError) {
      console.error = originalConsoleError;
      originalConsoleError = null;
    }
  };
}
export function getVisionModelError(): string {
  return lastEngineError;
}
export function resetVisionModelCache(): void {
  enginePromise = null;
  lastEngineError = "";
}
export async function initProctoringVision(): Promise<VisionEngine | null> {
  if (typeof window === "undefined" || navigator.webdriver) {
    return null;
  }
  if (!enginePromise) {
    enginePromise = (async () => {
      const releaseFilter = acquireTfliteConsoleFilter();
      try {
        lastEngineError = "";
        const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);
        let faceLandmarker: FaceLandmarker;
        try {
          faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "GPU" },
            runningMode: "VIDEO",
            numFaces: 3,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          });
        } catch {
          faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO",
            numFaces: 3,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          });
        }
        let objectDetector: ObjectDetector | null = null;
        try {
          objectDetector = await ObjectDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath: OBJECT_MODEL_URL, delegate: "GPU" },
            runningMode: "VIDEO",
            scoreThreshold: 0.42,
            maxResults: 5,
          });
        } catch {
          try {
            objectDetector = await ObjectDetector.createFromOptions(vision, {
              baseOptions: { modelAssetPath: OBJECT_MODEL_URL, delegate: "CPU" },
              runningMode: "VIDEO",
              scoreThreshold: 0.42,
              maxResults: 5,
            });
          } catch {
            objectDetector = null;
          }
        }
        return { faceLandmarker, objectDetector };
      } catch (err) {
        lastEngineError = err instanceof Error ? err.message : "Failed to initialize vision model";
        enginePromise = null;
        return null;
      } finally {
        releaseFilter();
      }
    })();
  }
  return enginePromise;
}
function extractEulerFromMatrix(data: number[]): { pitchDeg: number; yawDeg: number; rollDeg: number } {
  if (data.length < 12) {
    return { pitchDeg: 0, yawDeg: 0, rollDeg: 0 };
  }
  const r00 = data[0];
  const r10 = data[4];
  const r20 = data[8];
  const r21 = data[9];
  const r22 = data[10];
  const sy = Math.sqrt(r00 * r00 + r10 * r10);
  const pitchRad = sy > 1e-5 ? Math.atan2(r21, r22) : Math.atan2(-data[6], data[5]);
  const yawRad = Math.atan2(-r20, sy);
  const rollRad = sy > 1e-5 ? Math.atan2(r10, r00) : 0;
  const radToDeg = 180 / Math.PI;
  return {
    pitchDeg: pitchRad * radToDeg,
    yawDeg: yawRad * radToDeg,
    rollDeg: rollRad * radToDeg,
  };
}
function estimateIrisGazeOffset(landmarks: NormalizedLandmark[]): { irisX: number; irisY: number } {
  if (landmarks.length <= 477) {
    return { irisX: 0, irisY: 0 };
  }
  const lOuter = landmarks[33];
  const lInner = landmarks[133];
  const lIris = landmarks[468];
  const rInner = landmarks[362];
  const rOuter = landmarks[263];
  const rIris = landmarks[473];
  const lSpan = lInner.x - lOuter.x;
  const rSpan = rOuter.x - rInner.x;
  let sumX = 0;
  let countX = 0;
  if (Math.abs(lSpan) > 0.004) {
    const lRatio = (lIris.x - lOuter.x) / lSpan;
    sumX += lRatio - 0.5;
    countX += 1;
  }
  if (Math.abs(rSpan) > 0.004) {
    const rRatio = (rIris.x - rInner.x) / rSpan;
    sumX += rRatio - 0.5;
    countX += 1;
  }
  const lTop = landmarks[159];
  const lBot = landmarks[145];
  const rTop = landmarks[386];
  const rBot = landmarks[374];
  let sumY = 0;
  let countY = 0;
  const lVSpan = lBot.y - lTop.y;
  const rVSpan = rBot.y - rTop.y;
  if (Math.abs(lVSpan) > 0.003) {
    sumY += 0.5 - (lIris.y - lTop.y) / lVSpan;
    countY += 1;
  }
  if (Math.abs(rVSpan) > 0.003) {
    sumY += 0.5 - (rIris.y - rTop.y) / rVSpan;
    countY += 1;
  }
  return {
    irisX: countX > 0 ? sumX / countX : 0,
    irisY: countY > 0 ? sumY / countY : 0,
  };
}
function drawLandmarkOverlay(
  canvas: HTMLCanvasElement | null | undefined,
  video: HTMLVideoElement,
  allLandmarks: NormalizedLandmark[][],
  tone: "ok" | "warn" | "alert"
): void {
  if (!canvas) return;
  const viewW = canvas.clientWidth;
  const viewH = canvas.clientHeight;
  if (viewW === 0 || viewH === 0 || video.videoWidth === 0 || video.videoHeight === 0) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(viewW * dpr);
  const targetH = Math.round(viewH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewW, viewH);
  const scale = Math.max(viewW / video.videoWidth, viewH / video.videoHeight);
  const offsetX = (viewW - video.videoWidth * scale) / 2;
  const offsetY = (viewH - video.videoHeight * scale) / 2;
  const mapPoint = (lm: NormalizedLandmark) => ({
    x: lm.x * video.videoWidth * scale + offsetX,
    y: lm.y * video.videoHeight * scale + offsetY,
  });
  if (allLandmarks.length === 0) {
    ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(viewW * 0.24, viewH * 0.14, viewW * 0.52, viewH * 0.72);
    ctx.setLineDash([]);
    return;
  }
  const primaryColor = tone === "alert" ? "#ef4444" : tone === "warn" ? "#f59e0b" : "#10b981";
  const softColor =
    tone === "alert"
      ? "rgba(239, 68, 68, 0.72)"
      : tone === "warn"
        ? "rgba(245, 158, 11, 0.78)"
        : "rgba(52, 211, 153, 0.78)";
  for (let faceIdx = 0; faceIdx < allLandmarks.length; faceIdx++) {
    const face = allLandmarks[faceIdx];
    const color = faceIdx > 0 ? "#ef4444" : primaryColor;
    const dotFill = faceIdx > 0 ? "rgba(239, 68, 68, 0.85)" : softColor;
    ctx.fillStyle = dotFill;
    for (const idx of OVAL_AND_CONTOUR_POINTS) {
      const lm = face[idx];
      if (!lm) continue;
      const pt = mapPoint(lm);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    for (const idx of LEFT_EYE_POINTS) {
      const lm = face[idx];
      if (!lm) continue;
      const pt = mapPoint(lm);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const idx of RIGHT_EYE_POINTS) {
      const lm = face[idx];
      if (!lm) continue;
      const pt = mapPoint(lm);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    for (const centerIdx of [468, 473]) {
      const irisCenter = face[centerIdx];
      if (!irisCenter) continue;
      const cpt = mapPoint(irisCenter);
      ctx.beginPath();
      ctx.arc(cpt.x, cpt.y, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cpt.x, cpt.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.fillStyle = color;
    for (const idx of [...LEFT_IRIS_POINTS.slice(1), ...RIGHT_IRIS_POINTS.slice(1)]) {
      const lm = face[idx];
      if (!lm) continue;
      const pt = mapPoint(lm);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
export function detectEnvironmentViolations(): EnvironmentCheckResult {
  const reasons: string[] = [];
  if (typeof window === "undefined") {
    return { multiMonitor: false, pipActive: false, overlayExtension: false, reasons };
  }
  const extendedScreen = Boolean((window.screen as Screen & { isExtended?: boolean }).isExtended);
  if (extendedScreen) {
    reasons.push("Multiple displays / external monitor detected");
  }
  const pipActive = Boolean(document.pictureInPictureElement);
  if (pipActive) {
    reasons.push("Picture-in-Picture / screen-on-screen window active");
  }
  let overlayExtension = false;
  const suspiciousFrames = document.querySelectorAll(
    'iframe[src^="chrome-extension://"], iframe[src^="moz-extension://"], iframe[src^="edge-extension://"]'
  );
  if (suspiciousFrames.length > 0) {
    overlayExtension = true;
    reasons.push("Browser extension overlay injected into interview page");
  }
  return { multiMonitor: extendedScreen, pipActive, overlayExtension, reasons };
}
export function emptyProctorSnapshot(): ProctorSnapshot {
  return {
    frames_analyzed: 0,
    on_screen_frames: 0,
    look_away_events: 0,
    head_turn_events: 0,
    device_detections: 0,
    multi_face_events: 0,
    no_face_events: 0,
    tab_switches: 0,
    clipboard_pastes: 0,
    fullscreen_exits: 0,
    overlay_events: 0,
    strike_count: 0,
    caught_cheating: false,
    violation_reason: "",
    max_yaw_deg: 0,
    max_pitch_deg: 0,
    detected_devices: [],
  };
}
export class InterviewProctorTracker {
  private engine: VisionEngine | null = null;
  private snapshot: ProctorSnapshot = emptyProctorSnapshot();
  private pendingEvents: ProctorEventItem[] = [];
  private tickCount = 0;
  private baselinePitchDeg: number | null = null;
  private offAxisStreak = 0;
  private noFaceStreak = 0;
  private eyesClosedSince: number | null = null;
  private lastEventAt: Record<string, number> = {};
  private statusText = "Loading vision model...";
  private lastWarning = "";
  private lastGuidance = "";
  private lastEventType = "";
  private lastDevices: string[] = [];
  private attachedVideo: HTMLVideoElement | null = null;
  private captureCanvas: HTMLCanvasElement | null = null;
  private photoCaptureCount = 0;
  private lastPhotoCaptureAt = 0;
  attachVideo(video: HTMLVideoElement | null): void {
    this.attachedVideo = video;
  }
  async warmup(): Promise<boolean> {
    this.engine = await initProctoringVision();
    this.statusText = this.engine
      ? "OpenFace Vision Active"
      : lastEngineError
        ? `Vision error: ${lastEngineError}`
        : "Vision unavailable";
    return Boolean(this.engine);
  }
  isModelReady(): boolean {
    return Boolean(this.engine);
  }
  seedStrikeCount(existingStrikes: number): void {
    if (existingStrikes > this.snapshot.strike_count) {
      this.snapshot.strike_count = existingStrikes;
      if (existingStrikes > 5) {
        this.snapshot.caught_cheating = true;
      }
    }
  }
  getSnapshot(): ProctorSnapshot {
    return {
      ...this.snapshot,
      detected_devices: [...this.snapshot.detected_devices],
    };
  }
  getStatus(): string {
    return this.statusText;
  }
  getLatestWarning(): string {
    return this.lastGuidance || this.lastWarning;
  }
  getLatestGuidance(): string {
    return this.lastGuidance;
  }
  getLatestEventType(): string {
    return this.lastEventType;
  }
  drainEvents(): ProctorEventItem[] {
    if (this.pendingEvents.length === 0) return [];
    const copy = [...this.pendingEvents];
    this.pendingEvents = [];
    return copy;
  }
  requeueEvents(events: ProctorEventItem[]): void {
    if (events.length === 0) return;
    this.pendingEvents = [...events, ...this.pendingEvents].slice(0, 60);
  }
  private canEmit(key: string, cooldownMs: number, now: number): boolean {
    const prev = this.lastEventAt[key] || 0;
    if (now - prev < cooldownMs) return false;
    this.lastEventAt[key] = now;
    return true;
  }
  private buildGuidance(eventType: ProctorEventItem["event_type"], detail: string): string {
    switch (eventType) {
      case "look_away":
        if (detail.includes("Eyes remained closed")) {
          return "Please keep your eyes open and look directly into the screen.";
        }
        return "Look into the screen — please do not look anywhere else.";
      case "head_turn":
        return "Face the camera directly and look into the screen — do not turn away.";
      case "no_face":
        return "Move back into frame and look directly into the screen.";
      case "multiple_faces":
        return "Multiple people detected in view — ensure only you are in front of the camera.";
      case "device_detected":
        return "Keep phones, books, and other devices out of view and look into the screen.";
      case "tab_switch":
        return "Stay on the interview tab — do not switch windows or look elsewhere.";
      case "fullscreen_exit":
        return "Stay in fullscreen mode and keep looking directly into the screen.";
      case "screen_overlay":
        return "Close any overlays or split-screen tools and focus solely on the screen.";
      case "clipboard_paste":
        return "Please respond naturally in your own words while looking at the screen.";
      default:
        return "Look into the screen — please do not look anywhere else.";
    }
  }
  private estimateDataUrlBytes(dataUrl: string): number {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return dataUrl.length;
    return Math.floor(((dataUrl.length - commaIdx - 1) * 3) / 4);
  }
  private encodeSnapshotFrame(
    video: HTMLVideoElement,
    maxWidth: number
  ): { dataUrl: string; bytes: number } | undefined {
    if (!this.captureCanvas) {
      this.captureCanvas = document.createElement("canvas");
    }
    const targetW = Math.min(maxWidth, video.videoWidth);
    const targetH = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * targetW));
    if (this.captureCanvas.width !== targetW || this.captureCanvas.height !== targetH) {
      this.captureCanvas.width = targetW;
      this.captureCanvas.height = targetH;
    }
    const ctx = this.captureCanvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(video, 0, 0, targetW, targetH);
    const probeWebp = this.captureCanvas.toDataURL("image/webp", 0.78);
    const useWebp = probeWebp.startsWith("data:image/webp;base64,");
    const mime = useWebp ? "image/webp" : "image/jpeg";
    const qualities = useWebp ? [0.78, 0.70, 0.64, 0.58] : [0.76, 0.68, 0.62, 0.58];
    let bestDataUrl = useWebp ? probeWebp : this.captureCanvas.toDataURL(mime, qualities[0]);
    if (!bestDataUrl.startsWith(`data:${mime};base64,`)) {
      return undefined;
    }
    let bestBytes = this.estimateDataUrlBytes(bestDataUrl);
    if (bestBytes <= TARGET_SNAPSHOT_BYTES) {
      return { dataUrl: bestDataUrl, bytes: bestBytes };
    }
    for (let i = 1; i < qualities.length; i++) {
      const candidate = this.captureCanvas.toDataURL(mime, qualities[i]);
      if (!candidate.startsWith(`data:${mime};base64,`)) continue;
      bestDataUrl = candidate;
      bestBytes = this.estimateDataUrlBytes(candidate);
      if (bestBytes <= TARGET_SNAPSHOT_BYTES) {
        break;
      }
    }
    return { dataUrl: bestDataUrl, bytes: bestBytes };
  }
  private captureIntrusionPhoto(
    eventType: ProctorEventItem["event_type"],
    videoOverride?: HTMLVideoElement | null
  ): string | undefined {
    if (typeof document === "undefined" || this.photoCaptureCount >= MAX_CAPTURES_PER_SESSION) {
      return undefined;
    }
    const now = Date.now();
    if (
      now - this.lastPhotoCaptureAt < MIN_CAPTURE_GAP_MS &&
      eventType !== "device_detected" &&
      eventType !== "multiple_faces"
    ) {
      return undefined;
    }
    const video = videoOverride || this.attachedVideo;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return undefined;
    }
    try {
      let best = this.encodeSnapshotFrame(video, 480);
      if (!best) return undefined;
      if (best.bytes > HARD_MAX_SNAPSHOT_BYTES) {
        const compact = this.encodeSnapshotFrame(video, 400);
        if (compact && compact.bytes < best.bytes) {
          best = compact;
        }
      }
      this.photoCaptureCount += 1;
      this.lastPhotoCaptureAt = now;
      return best.dataUrl;
    } catch {
      return undefined;
    }
  }
  private registerStrike(
    turnIndex: number,
    eventType: ProctorEventItem["event_type"],
    severity: ProctorEventItem["severity"],
    confidence: number,
    detail: string,
    metrics: OpenFaceFrameMetrics,
    videoOverride?: HTMLVideoElement | null
  ): void {
    this.snapshot.strike_count += 1;
    this.lastWarning = detail;
    this.lastEventType = eventType;
    this.lastGuidance = this.buildGuidance(eventType, detail);
    if (this.snapshot.strike_count > 5) {
      this.snapshot.caught_cheating = true;
      this.snapshot.violation_reason = "Session paused after repeated off-screen focus or environment interruptions.";
    }
    const snapshotDataUrl = this.captureIntrusionPhoto(eventType, videoOverride);
    this.pendingEvents.push({
      turn_index: turnIndex,
      event_type: eventType,
      severity,
      confidence,
      detail,
      metrics,
      snapshot_data_url: snapshotDataUrl,
      occurred_at: new Date().toISOString(),
    });
    if (this.pendingEvents.length > 60) {
      this.pendingEvents.shift();
    }
  }
  recordTabSwitch(turnIndex: number, reason: string): void {
    const now = Date.now();
    if (!this.canEmit("tab_switch", 2500, now)) return;
    this.snapshot.tab_switches += 1;
    this.registerStrike(turnIndex, "tab_switch", "high", 1.0, reason, {
      pose_Rx: 0,
      pose_Ry: 0,
      pose_Rz: 0,
      gaze_angle_x: 0,
      gaze_angle_y: 0,
      confidence: 1.0,
      face_count: 1,
    });
  }
  recordFullscreenExit(turnIndex: number): void {
    const now = Date.now();
    if (!this.canEmit("fullscreen_exit", 2000, now)) return;
    this.snapshot.fullscreen_exits += 1;
    this.registerStrike(
      turnIndex,
      "fullscreen_exit",
      "high",
      1.0,
      "Exited fullscreen mode during active interview",
      {
        pose_Rx: 0,
        pose_Ry: 0,
        pose_Rz: 0,
        gaze_angle_x: 0,
        gaze_angle_y: 0,
        confidence: 1.0,
        face_count: 1,
      }
    );
  }
  recordScreenOverlay(turnIndex: number, reason: string): void {
    const now = Date.now();
    if (!this.canEmit("screen_overlay", 3000, now)) return;
    this.snapshot.overlay_events += 1;
    this.registerStrike(turnIndex, "screen_overlay", "high", 1.0, reason, {
      pose_Rx: 0,
      pose_Ry: 0,
      pose_Rz: 0,
      gaze_angle_x: 0,
      gaze_angle_y: 0,
      confidence: 1.0,
      face_count: 1,
    });
  }
  recordClipboardPaste(turnIndex: number, charCount: number): void {
    const now = Date.now();
    if (!this.canEmit("clipboard_paste", 2000, now)) return;
    this.snapshot.clipboard_pastes += 1;
    this.registerStrike(
      turnIndex,
      "clipboard_paste",
      "high",
      1.0,
      `Clipboard text pasted (${charCount} chars)`,
      {
        pose_Rx: 0,
        pose_Ry: 0,
        pose_Rz: 0,
        gaze_angle_x: 0,
        gaze_angle_y: 0,
        confidence: 1.0,
        face_count: 1,
      }
    );
  }
  private defaultTelemetry(status: string): LiveProctorTelemetry {
    return {
      modelReady: Boolean(this.engine),
      faceCount: 0,
      aligned: false,
      yawDeg: 0,
      pitchDeg: 0,
      gazeX: 0,
      gazeY: 0,
      gazeLabel: "Waiting",
      detectedDevices: [...this.lastDevices],
      status,
      strikeCount: this.snapshot.strike_count,
      caughtCheating: this.snapshot.caught_cheating,
      latestWarning: this.lastGuidance || this.lastWarning,
      latestGuidance: this.lastGuidance,
      latestEventType: this.lastEventType,
      lastError: lastEngineError,
    };
  }
  inspectFrameForPreCheck(
    video: HTMLVideoElement | null,
    overlayCanvas?: HTMLCanvasElement | null
  ): LiveProctorTelemetry {
    if (!this.engine || !video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return this.defaultTelemetry(this.engine ? "Waiting for camera frame" : this.statusText);
    }
    const releaseFilter = acquireTfliteConsoleFilter();
    try {
      const tsFace = nextMonotonicTimestamp(lastFaceTimestampMs);
      lastFaceTimestampMs = tsFace;
      const faceResult = this.engine.faceLandmarker.detectForVideo(video, tsFace);
      const allLandmarks = faceResult.faceLandmarks || [];
      const faceCount = allLandmarks.length;
      const detectedDevices: string[] = [];
      if (this.engine.objectDetector && this.tickCount % 3 === 0) {
        const tsObj = nextMonotonicTimestamp(lastObjTimestampMs);
        lastObjTimestampMs = tsObj;
        const objResult = this.engine.objectDetector.detectForVideo(video, tsObj);
        for (const det of objResult.detections || []) {
          const cat = det.categories?.[0];
          const label = (cat?.categoryName || "").toLowerCase();
          if (SUSPICIOUS_DEVICE_LABELS.has(label) && (cat?.score || 0) >= 0.42) {
            detectedDevices.push(label);
          }
        }
        this.lastDevices = detectedDevices;
      }
      this.tickCount += 1;
      if (faceCount === 0) {
        drawLandmarkOverlay(overlayCanvas, video, [], "alert");
        return {
          ...this.defaultTelemetry("No face visible — sit squarely in front of the camera"),
          modelReady: true,
          detectedDevices: [...this.lastDevices],
        };
      }
      const matrixData = faceResult.facialTransformationMatrixes?.[0]?.data || [];
      const { pitchDeg, yawDeg } = extractEulerFromMatrix(matrixData);
      const { irisX, irisY } = estimateIrisGazeOffset(allLandmarks[0]);
      const preBlendMap: Record<string, number> = {};
      for (const cat of faceResult.faceBlendshapes?.[0]?.categories || []) {
        preBlendMap[cat.categoryName] = cat.score;
      }
      const preBlink = ((preBlendMap.eyeBlinkLeft || 0) + (preBlendMap.eyeBlinkRight || 0)) / 2 >= 0.45;
      const headOff = Math.abs(yawDeg) >= 17 || Math.abs(pitchDeg) >= 22;
      const gazeOff = !preBlink && Math.abs(irisX) >= 0.16;
      const tone: "ok" | "warn" | "alert" =
        faceCount > 1 || this.lastDevices.length > 0 ? "alert" : headOff || gazeOff ? "warn" : "ok";
      drawLandmarkOverlay(overlayCanvas, video, allLandmarks, tone);
      let status = "Face & eye landmarks locked";
      let aligned = true;
      if (faceCount > 1) {
        status = `${faceCount} faces detected — only candidate allowed`;
        aligned = false;
      } else if (this.lastDevices.length > 0) {
        status = `Remove external device (${this.lastDevices[0]}) from view`;
        aligned = false;
      } else if (headOff) {
        status = "Face straight at camera";
        aligned = false;
      } else if (gazeOff) {
        status = "Look straight at screen";
        aligned = false;
      }
      return {
        modelReady: true,
        faceCount,
        aligned,
        yawDeg: Math.round(yawDeg),
        pitchDeg: Math.round(pitchDeg),
        gazeX: Number(irisX.toFixed(2)),
        gazeY: Number(irisY.toFixed(2)),
        gazeLabel: gazeOff ? "Off-screen" : "Centered",
        detectedDevices: [...this.lastDevices],
        status,
        strikeCount: this.snapshot.strike_count,
        caughtCheating: this.snapshot.caught_cheating,
        latestWarning: this.lastGuidance || this.lastWarning,
        latestGuidance: this.lastGuidance,
        latestEventType: this.lastEventType,
        lastError: "",
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Vision frame error";
      lastEngineError = msg;
      return this.defaultTelemetry(`Vision error: ${msg}`);
    } finally {
      releaseFilter();
    }
  }
  analyzeVideoFrame(
    video: HTMLVideoElement | null,
    turnIndex: number,
    overlayCanvas?: HTMLCanvasElement | null
  ): LiveProctorTelemetry {
    if (video) {
      this.attachedVideo = video;
    }
    if (!this.engine || !video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return this.defaultTelemetry(this.statusText);
    }
    const wallNow = Date.now();
    this.tickCount += 1;
    const releaseFilter = acquireTfliteConsoleFilter();
    try {
      const tsFace = nextMonotonicTimestamp(lastFaceTimestampMs);
      lastFaceTimestampMs = tsFace;
      const faceResult = this.engine.faceLandmarker.detectForVideo(video, tsFace);
      const allLandmarks = faceResult.faceLandmarks || [];
      const faceCount = allLandmarks.length;
      this.snapshot.frames_analyzed += 1;
      let yawDeg = 0;
      let relPitchDeg = 0;
      let rollDeg = 0;
      let combinedGazeX = 0;
      let combinedGazeY = 0;
      let gazeOff = false;
      let headOff = false;
      let extendedEyesClosed = false;
      if (faceCount === 0) {
        this.noFaceStreak += 1;
        this.offAxisStreak = 0;
        this.eyesClosedSince = null;
        drawLandmarkOverlay(overlayCanvas, video, [], "alert");
        if (this.noFaceStreak >= 4 && this.canEmit("no_face", 3500, wallNow)) {
          this.snapshot.no_face_events += 1;
          this.registerStrike(turnIndex, "no_face", "high", 0.94, "Face not visible in camera frame", {
            pose_Rx: 0,
            pose_Ry: 0,
            pose_Rz: 0,
            gaze_angle_x: 0,
            gaze_angle_y: 0,
            confidence: 0,
            face_count: 0,
          }, video);
        }
        this.statusText = "Face missing — look into screen";
      } else {
        this.noFaceStreak = 0;
        if (faceCount > 1 && this.canEmit("multiple_faces", 4500, wallNow)) {
          this.snapshot.multi_face_events += 1;
          this.registerStrike(
            turnIndex,
            "multiple_faces",
            "high",
            0.95,
            `${faceCount} faces detected in camera frame`,
            {
              pose_Rx: 0,
              pose_Ry: 0,
              pose_Rz: 0,
              gaze_angle_x: 0,
              gaze_angle_y: 0,
              confidence: 0.95,
              face_count: faceCount,
            },
            video
          );
        }
        const matrixData = faceResult.facialTransformationMatrixes?.[0]?.data || [];
        const euler = extractEulerFromMatrix(matrixData);
        yawDeg = euler.yawDeg;
        rollDeg = euler.rollDeg;
        if (this.baselinePitchDeg === null && Math.abs(yawDeg) < 14) {
          this.baselinePitchDeg = euler.pitchDeg;
        }
        relPitchDeg = this.baselinePitchDeg !== null ? euler.pitchDeg - this.baselinePitchDeg : euler.pitchDeg;
        this.snapshot.max_yaw_deg = Math.max(this.snapshot.max_yaw_deg, Math.round(Math.abs(yawDeg) * 10) / 10);
        this.snapshot.max_pitch_deg = Math.max(this.snapshot.max_pitch_deg, Math.round(Math.abs(relPitchDeg) * 10) / 10);
        const blendMap: Record<string, number> = {};
        for (const cat of faceResult.faceBlendshapes?.[0]?.categories || []) {
          blendMap[cat.categoryName] = cat.score;
        }
        const lookRight = ((blendMap.eyeLookInLeft || 0) + (blendMap.eyeLookOutRight || 0)) / 2;
        const lookLeft = ((blendMap.eyeLookOutLeft || 0) + (blendMap.eyeLookInRight || 0)) / 2;
        const lookDown = ((blendMap.eyeLookDownLeft || 0) + (blendMap.eyeLookDownRight || 0)) / 2;
        const lookUp = ((blendMap.eyeLookUpLeft || 0) + (blendMap.eyeLookUpRight || 0)) / 2;
        const blinkAvg = ((blendMap.eyeBlinkLeft || 0) + (blendMap.eyeBlinkRight || 0)) / 2;
        const faceLm = allLandmarks[0];
        const lEyeWidth = faceLm[133] && faceLm[33] ? Math.abs(faceLm[133].x - faceLm[33].x) : 0;
        const lLidGap = faceLm[145] && faceLm[159] ? Math.abs(faceLm[145].y - faceLm[159].y) : 0;
        const rEyeWidth = faceLm[263] && faceLm[362] ? Math.abs(faceLm[263].x - faceLm[362].x) : 0;
        const rLidGap = faceLm[374] && faceLm[386] ? Math.abs(faceLm[374].y - faceLm[386].y) : 0;
        const avgEyeAspect =
          lEyeWidth > 0.004 && rEyeWidth > 0.004
            ? (lLidGap / lEyeWidth + rLidGap / rEyeWidth) / 2
            : 0.3;
        const eyesClosed = blinkAvg >= 0.45 || avgEyeAspect < 0.14;
        const blendGazeX = lookRight - lookLeft;
        const blendGazeY = lookUp - lookDown;
        const { irisX, irisY } = estimateIrisGazeOffset(faceLm);
        combinedGazeX = Math.abs(irisX) >= Math.abs(blendGazeX) ? irisX : blendGazeX;
        combinedGazeY = Math.abs(irisY) >= Math.abs(blendGazeY) ? irisY : blendGazeY;
        headOff = Math.abs(yawDeg) >= 16 || Math.abs(relPitchDeg) >= 16;
        gazeOff = !eyesClosed && (Math.abs(irisX) >= 0.14 || Math.abs(blendGazeX) >= 0.24 || lookDown >= 0.30 || lookUp >= 0.32);
        const metricsPayload: OpenFaceFrameMetrics = {
          pose_Rx: Number(((relPitchDeg * Math.PI) / 180).toFixed(3)),
          pose_Ry: Number(((yawDeg * Math.PI) / 180).toFixed(3)),
          pose_Rz: Number(((rollDeg * Math.PI) / 180).toFixed(3)),
          gaze_angle_x: Number(combinedGazeX.toFixed(3)),
          gaze_angle_y: Number(combinedGazeY.toFixed(3)),
          confidence: 0.94,
          face_count: faceCount,
        };
        if (eyesClosed && !headOff) {
          this.offAxisStreak = 0;
          if (this.eyesClosedSince === null) {
            this.eyesClosedSince = wallNow;
          }
          const closedMs = wallNow - this.eyesClosedSince;
          if (closedMs >= 2600) {
            extendedEyesClosed = true;
            if (this.canEmit("eyes_closed", 4000, wallNow)) {
              this.snapshot.look_away_events += 1;
              this.registerStrike(
                turnIndex,
                "look_away",
                "medium",
                0.90,
                `Eyes remained closed for ${(closedMs / 1000).toFixed(1)}s`,
                metricsPayload,
                video
              );
            }
            this.statusText = "Open eyes & look into screen";
          } else {
            this.snapshot.on_screen_frames += 1;
            this.statusText = faceCount > 1 ? "Multiple faces detected" : "Proctor active";
          }
        } else {
          this.eyesClosedSince = null;
          if (headOff || gazeOff) {
            this.offAxisStreak += 1;
            if (this.offAxisStreak >= 3) {
              if (headOff && this.canEmit("head_turn", 3500, wallNow)) {
                const dir = yawDeg < -6 ? "left" : yawDeg > 6 ? "right" : relPitchDeg > 0 ? "down" : "up";
                this.snapshot.head_turn_events += 1;
                this.registerStrike(
                  turnIndex,
                  "head_turn",
                  "medium",
                  0.91,
                  `Head turned ${dir} (${Math.round(Math.abs(yawDeg))}° yaw)`,
                  metricsPayload,
                  video
                );
              } else if (!headOff && gazeOff && this.canEmit("look_away", 3500, wallNow)) {
                const dir = lookDown >= 0.30 ? "down" : combinedGazeX > 0 ? "right" : "left";
                this.snapshot.look_away_events += 1;
                this.registerStrike(
                  turnIndex,
                  "look_away",
                  "medium",
                  0.89,
                  `Eyes looked ${dir} away from screen`,
                  metricsPayload,
                  video
                );
              }
            }
            this.statusText = headOff ? "Face straight at screen" : "Look into the screen — do not look away";
          } else {
            this.offAxisStreak = 0;
            this.snapshot.on_screen_frames += 1;
            this.statusText = faceCount > 1 ? "Multiple faces detected" : "Proctor active";
          }
        }
      }
      if (this.engine.objectDetector && this.tickCount % 4 === 0) {
        const tsObj = nextMonotonicTimestamp(lastObjTimestampMs);
        lastObjTimestampMs = tsObj;
        const objResult = this.engine.objectDetector.detectForVideo(video, tsObj);
        const currentDevices: string[] = [];
        for (const det of objResult.detections || []) {
          const cat = det.categories?.[0];
          const label = (cat?.categoryName || "").toLowerCase();
          const score = cat?.score || 0;
          if (SUSPICIOUS_DEVICE_LABELS.has(label) && score >= 0.42) {
            currentDevices.push(label);
            if (this.canEmit(`device:${label}`, 5000, wallNow)) {
              this.snapshot.device_detections += 1;
              if (!this.snapshot.detected_devices.includes(label)) {
                this.snapshot.detected_devices.push(label);
              }
              const sev = label === "cell phone" || label === "laptop" || label === "tablet" ? "high" : "medium";
              this.registerStrike(
                turnIndex,
                "device_detected",
                sev,
                Number(score.toFixed(2)),
                `External device visible on camera: ${label} (${Math.round(score * 100)}%)`,
                {
                  pose_Rx: 0,
                  pose_Ry: 0,
                  pose_Rz: 0,
                  gaze_angle_x: 0,
                  gaze_angle_y: 0,
                  confidence: Number(score.toFixed(2)),
                  face_count: faceCount,
                  detected_label: label,
                },
                video
              );
              this.statusText = `Device flagged: ${label}`;
            }
            break;
          }
        }
        this.lastDevices = currentDevices;
      }
      if (faceCount > 0) {
        const tone: "ok" | "warn" | "alert" =
          faceCount > 1 || this.lastDevices.length > 0
            ? "alert"
            : headOff || gazeOff || extendedEyesClosed
              ? "warn"
              : "ok";
        drawLandmarkOverlay(overlayCanvas, video, allLandmarks, tone);
      }
      return {
        modelReady: true,
        faceCount,
        aligned: faceCount === 1 && !headOff && !gazeOff && !extendedEyesClosed && this.lastDevices.length === 0,
        yawDeg: Math.round(yawDeg),
        pitchDeg: Math.round(relPitchDeg),
        gazeX: Number(combinedGazeX.toFixed(2)),
        gazeY: Number(combinedGazeY.toFixed(2)),
        gazeLabel:
          faceCount === 0
            ? "Missing"
            : extendedEyesClosed
              ? "Eyes closed"
              : headOff
                ? "Head turned"
                : gazeOff
                  ? "Off-screen"
                  : "Centered",
        detectedDevices: [...this.lastDevices],
        status: this.statusText,
        strikeCount: this.snapshot.strike_count,
        caughtCheating: this.snapshot.caught_cheating,
        latestWarning: this.lastGuidance || this.lastWarning,
        latestGuidance: this.lastGuidance,
        latestEventType: this.lastEventType,
        lastError: "",
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Vision inference error";
      lastEngineError = msg;
      this.statusText = `Vision error: ${msg}`;
      return this.defaultTelemetry(this.statusText);
    } finally {
      releaseFilter();
    }
  }
}
