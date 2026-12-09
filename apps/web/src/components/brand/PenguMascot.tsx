"use client";

import { useEffect, useState } from "react";

export type PenguMascotVariant =
  | "hero"
  | "wave"
  | "happy"
  | "idle"
  | "wink"
  | "nod"
  | "love"
  | "think"
  | "alert"
  | "sad"
  | "spin"
  | "run"
  | "sleep"
  | "excited"
  | "draw"
  | "search"
  | "sketch"
  | "render"
  | "export"
  | "publish"
  | "fix"
  | "peek"
  | "peek-alert"
  | "head"
  | "walk";

const WALK_FRAMES = [
  "/mascot/walk-1.png",
  "/mascot/walk-2.png",
  "/mascot/walk-3.png",
  "/mascot/walk-4.png",
] as const;

const VARIANT_ANIMATION_CLASS: Record<PenguMascotVariant, string> = {
  hero: "pengu-anim-float",
  wave: "pengu-anim-float",
  happy: "pengu-anim-bounce",
  idle: "pengu-anim-breathe",
  wink: "pengu-anim-float",
  nod: "pengu-anim-breathe",
  love: "pengu-anim-breathe",
  think: "pengu-anim-wiggle",
  alert: "pengu-anim-bounce",
  sad: "pengu-anim-breathe",
  spin: "pengu-anim-wiggle",
  run: "pengu-anim-bounce",
  sleep: "pengu-anim-breathe",
  excited: "pengu-anim-bounce",
  draw: "pengu-anim-float",
  search: "pengu-anim-wiggle",
  sketch: "pengu-anim-wiggle",
  render: "pengu-anim-bounce",
  export: "pengu-anim-bounce",
  publish: "pengu-anim-bounce",
  fix: "pengu-anim-wiggle",
  peek: "pengu-anim-float",
  "peek-alert": "pengu-anim-bounce",
  head: "",
  walk: "",
};

const SIZE_MAP = {
  xs: 28,
  sm: 48,
  md: 72,
  lg: 112,
  xl: 156,
} as const;

interface PenguMascotProps {
  variant?: PenguMascotVariant;
  size?: keyof typeof SIZE_MAP | number;
  animate?: boolean;
  label?: string;
  className?: string;
}

export function PenguMascot({
  variant = "idle",
  size = "md",
  animate = true,
  label,
  className = "",
}: PenguMascotProps) {
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    if (variant !== "walk" || !animate) return;
    // Preload walk frames for flicker-free cycling
    for (const src of WALK_FRAMES) {
      const img = new Image();
      img.src = src;
    }
    const timer = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % WALK_FRAMES.length);
    }, 180);
    return () => clearInterval(timer);
  }, [variant, animate]);

  const px = typeof size === "number" ? size : SIZE_MAP[size];
  const src =
    variant === "walk" ? WALK_FRAMES[frameIdx] : `/mascot/${variant}.png`;
  const animClass = animate ? VARIANT_ANIMATION_CLASS[variant] : "";

  return (
    <span
      className={`inline-flex flex-col items-center justify-center gap-2 select-none ${className}`}
    >
      <img
        src={src}
        alt={label ?? `Pengu ${variant}`}
        width={px}
        height={px}
        draggable={false}
        style={{ width: px, height: px }}
        className={`object-contain ${animClass}`}
      />
      {label && (
        <span className="font-mono text-xs tracking-[0.06em] text-ink-secondary">
          {label}
        </span>
      )}
    </span>
  );
}
