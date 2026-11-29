"use client";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import type { PointerEvent, ReactNode } from "react";
export function SpatialTiltFrame({
  children,
  className = "",
  maxTiltX = 7,
  maxTiltY = 9,
}: {
  children: ReactNode;
  className?: string;
  maxTiltX?: number;
  maxTiltY?: number;
}) {
  const reduced = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rotateX = useSpring(rawX, { stiffness: 190, damping: 22, mass: 0.6 });
  const rotateY = useSpring(rawY, { stiffness: 190, damping: 22, mass: 0.6 });
  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rawX.set(-ny * maxTiltX * 2);
    rawY.set(nx * maxTiltY * 2);
  };
  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };
  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`domi-scene-3d select-none ${className}`}
    >
      <motion.div
        style={reduced ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="domi-preserve-3d relative w-full transition-shadow duration-300"
      >
        {children}
      </motion.div>
    </div>
  );
}
const CUBE_PALETTES = {
  emerald: {
    border: "border-[#1d7347]/45",
    bg: "bg-[#eaf4ee]/90",
    text: "text-[#165b38]",
    back: "bg-[#d2efe0]/85",
  },
  cobalt: {
    border: "border-[#2563eb]/45",
    bg: "bg-[#eff6ff]/90",
    text: "text-[#1d4ed8]",
    back: "bg-[#dbeafe]/85",
  },
} as const;
export function IsometricCube3D({
  variant = "emerald",
  faces = ["6X", "AI", "QR", "OCR", "STT", "3D"],
  size = 44,
}: {
  variant?: keyof typeof CUBE_PALETTES;
  faces?: [string, string, string, string, string, string];
  size?: number;
}) {
  const palette = CUBE_PALETTES[variant];
  const half = size / 2;
  const faceClass = `domi-cube-face flex items-center justify-center rounded-lg border font-mono text-[10px] font-bold tracking-tight shadow-sm backdrop-blur-sm ${palette.border} ${palette.bg} ${palette.text}`;
  return (
    <div
      aria-hidden="true"
      className="domi-scene-3d flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <div className="domi-cube-3d" style={{ width: size, height: size }}>
        <div className={faceClass} style={{ transform: `rotateY(0deg) translateZ(${half}px)` }}>
          {faces[0]}
        </div>
        <div
          className={`${faceClass} ${palette.back}`}
          style={{ transform: `rotateY(180deg) translateZ(${half}px)` }}
        >
          {faces[1]}
        </div>
        <div className={faceClass} style={{ transform: `rotateY(90deg) translateZ(${half}px)` }}>
          {faces[2]}
        </div>
        <div className={faceClass} style={{ transform: `rotateY(-90deg) translateZ(${half}px)` }}>
          {faces[3]}
        </div>
        <div className={faceClass} style={{ transform: `rotateX(90deg) translateZ(${half}px)` }}>
          {faces[4]}
        </div>
        <div
          className={`${faceClass} ${palette.back}`}
          style={{ transform: `rotateX(-90deg) translateZ(${half}px)` }}
        >
          {faces[5]}
        </div>
      </div>
    </div>
  );
}
export function OrbitalHalo3D({
  variant = "cobalt",
  tags = ["IST Lock", "0-Login", "Webcam Audit"],
}: {
  variant?: "emerald" | "cobalt";
  tags?: [string, string, string];
}) {
  const borderCol = variant === "cobalt" ? "border-[#2563eb]/25" : "border-[#1d7347]/25";
  const pillCol =
    variant === "cobalt"
      ? "border-[#2563eb]/30 bg-white/95 text-[#1d4ed8]"
      : "border-[#1d7347]/30 bg-white/95 text-[#165b38]";
  return (
    <div aria-hidden="true" className="domi-scene-3d pointer-events-none relative mx-auto h-28 w-48 sm:h-32 sm:w-56">
      <div
        className={`domi-orbit-ring absolute left-1/2 top-1/2 -ml-20 -mt-20 h-40 w-40 rounded-full border border-dashed sm:-ml-24 sm:-mt-24 sm:h-48 sm:w-48 ${borderCol}`}
      >
        <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
          <span className={`domi-orbit-node inline-block whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold shadow-sm ${pillCol}`}>
            {tags[0]}
          </span>
        </div>
        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2">
          <span className={`domi-orbit-node inline-block whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold shadow-sm ${pillCol}`}>
            {tags[1]}
          </span>
        </div>
        <div className="absolute -right-6 top-1/2 -translate-y-1/2">
          <span className={`domi-orbit-node inline-block whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold shadow-sm ${pillCol}`}>
            {tags[2]}
          </span>
        </div>
      </div>
    </div>
  );
}