"use client";
import { useCallback, useMemo, useRef } from "react";
import { useAnimate, useReducedMotion, type Transition } from "motion/react";
interface RandomLetterSwapProps {
  label: string;
  className?: string;
  staggerDuration?: number;
  transition?: Transition;
}
export function RandomLetterSwap({
  label,
  className = "",
  staggerDuration = 0.025,
  transition = { duration: 0.6, type: "spring" },
}: RandomLetterSwapProps) {
  const [scope, animate] = useAnimate();
  const reduced = useReducedMotion();
  const activeRef = useRef(false);
  const chars = useMemo(() => Array.from(label), [label]);
  const getShuffledOrder = useCallback((count: number) => {
    const order = Array.from({ length: count }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }, []);
  const handleHoverStart = useCallback(() => {
    if (reduced || activeRef.current || !scope.current) return;
    activeRef.current = true;
    const order = getShuffledOrder(chars.length);
    const letters = scope.current.querySelectorAll(".rls-letter");
    const secondary = scope.current.querySelectorAll(".rls-letter-secondary");
    order.forEach((charIndex, step) => {
      const delay = step * staggerDuration;
      const topEl = letters[charIndex];
      const bottomEl = secondary[charIndex];
      if (topEl) {
        animate(topEl, { y: "-100%" }, { ...transition, delay });
      }
      if (bottomEl) {
        animate(bottomEl, { y: "0%" }, { ...transition, delay });
      }
    });
  }, [animate, chars.length, getShuffledOrder, reduced, scope, staggerDuration, transition]);
  const handleHoverEnd = useCallback(() => {
    if (reduced || !activeRef.current || !scope.current) return;
    activeRef.current = false;
    const order = getShuffledOrder(chars.length);
    const letters = scope.current.querySelectorAll(".rls-letter");
    const secondary = scope.current.querySelectorAll(".rls-letter-secondary");
    order.forEach((charIndex, step) => {
      const delay = step * staggerDuration;
      const topEl = letters[charIndex];
      const bottomEl = secondary[charIndex];
      if (topEl) {
        animate(topEl, { y: "0%" }, { ...transition, delay });
      }
      if (bottomEl) {
        animate(bottomEl, { y: "100%" }, { ...transition, delay });
      }
    });
  }, [animate, chars.length, getShuffledOrder, reduced, scope, staggerDuration, transition]);
  return (
    <span
      ref={scope}
      onMouseEnter={handleHoverStart}
      onMouseLeave={handleHoverEnd}
      className={`inline-flex items-center select-none ${className}`}
    >
      <span className="sr-only">{label}</span>
      {chars.map((char, idx) => (
        <span
          key={`${idx}-${char}`}
          aria-hidden="true"
          className="relative inline-flex overflow-hidden leading-[1.35]"
        >
          <span className="rls-letter inline-block whitespace-pre will-change-transform">
            {char === " " ? "\u00A0" : char}
          </span>
          <span
            className="rls-letter-secondary absolute inset-0 inline-block whitespace-pre will-change-transform"
            style={{ transform: "translateY(100%)" }}
          >
            {char === " " ? "\u00A0" : char}
          </span>
        </span>
      ))}
    </span>
  );
}
