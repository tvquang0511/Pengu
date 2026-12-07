"use client";

import { useEffect, useRef, useState } from "react";
import { PenguMascot, type PenguMascotVariant } from "./PenguMascot";

const BUDDY_MOODS: Array<{ variant: PenguMascotVariant; line: string }> = [
  { variant: "wave", line: "Chào bạn! Hôm nay vẽ bộ nào?" },
  { variant: "happy", line: "Render xong là lên xu hướng!" },
  { variant: "wink", line: "Kéo mình đi đâu cũng được nha." },
  { variant: "love", line: "Truyện này chạm cảm xúc lắm!" },
  { variant: "think", line: "Đang nghĩ plot twist cho bạn..." },
  { variant: "excited", line: "Xuất ZIP đăng TikTok thôi!" },
  { variant: "walk", line: "Lạch bạch đi săn truyện mới..." },
  { variant: "spin", line: "Xoay một vòng lấy cảm hứng!" },
  { variant: "run", line: "Chạy deadline 10 khung tranh!" },
  { variant: "draw", line: "Thêm một ngôi sao cho đẹp nè." },
  { variant: "nod", line: "Ý tưởng này duyệt luôn!" },
  { variant: "sleep", line: "Khò khò... bấm cái nữa dậy liền." },
  { variant: "alert", line: "Khoan! Kiểm tra lời thoại chưa?" },
  { variant: "hero", line: "Pengu luôn sẵn sàng!" },
];

const STORAGE_POS_KEY = "pengu.floatingBuddy.pos";
const STORAGE_HIDDEN_KEY = "pengu.floatingBuddy.hidden";
const BUDDY_SIZE = 104;

function clampPosition(x: number, y: number) {
  if (typeof window === "undefined") return { x, y };
  const maxX = Math.max(12, window.innerWidth - BUDDY_SIZE - 12);
  const maxY = Math.max(12, window.innerHeight - BUDDY_SIZE - 12);
  return {
    x: Math.min(Math.max(12, x), maxX),
    y: Math.min(Math.max(12, y), maxY),
  };
}

export function PenguFloatingBuddy() {
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [moodIdx, setMoodIdx] = useState(0);
  const [speech, setSpeech] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
    try {
      const savedHidden = localStorage.getItem(STORAGE_HIDDEN_KEY);
      if (savedHidden === "1") setHidden(true);

      const savedPos = localStorage.getItem(STORAGE_POS_KEY);
      if (savedPos) {
        const parsed = JSON.parse(savedPos) as { x: number; y: number };
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          setPos(clampPosition(parsed.x, parsed.y));
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    setPos(
      clampPosition(
        window.innerWidth - BUDDY_SIZE - 24,
        window.innerHeight - BUDDY_SIZE - 24,
      ),
    );
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const onResize = () => {
      setPos((prev) => (prev ? clampPosition(prev.x, prev.y) : prev));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mounted]);

  useEffect(() => {
    return () => {
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    };
  }, []);

  if (!mounted || !pos) return null;

  const currentMood = BUDDY_MOODS[moodIdx] ?? BUDDY_MOODS[0];

  function pickRandomMood() {
    let next = moodIdx;
    if (BUDDY_MOODS.length > 1) {
      while (next === moodIdx) {
        next = Math.floor(Math.random() * BUDDY_MOODS.length);
      }
    }
    setMoodIdx(next);
    setSpeech(BUDDY_MOODS[next].line);
    if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    speechTimerRef.current = setTimeout(() => {
      setSpeech(null);
    }, 2800);
  }

  function toggleHidden(nextHidden: boolean) {
    setHidden(nextHidden);
    try {
      localStorage.setItem(STORAGE_HIDDEN_KEY, nextHidden ? "1" : "0");
    } catch {
      // ignore
    }
  }

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => toggleHidden(false)}
        title="Gọi Pengu ra màn hình"
        className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-1.5 border border-hairline bg-surface/95 px-2.5 py-1.5 font-mono text-[11px] text-ink-secondary shadow-sm backdrop-blur-sm transition hover:border-vermilion hover:text-ink"
      >
        <img
          src="/mascot/head.png"
          alt="Pengu"
          width={20}
          height={20}
          className="h-5 w-5 object-contain"
        />
        <span>Pengu</span>
      </button>
    );
  }

  return (
    <div
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${BUDDY_SIZE}px`,
        height: `${BUDDY_SIZE}px`,
        touchAction: "none",
      }}
      className={`group fixed z-40 select-none ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button[data-hide-buddy]")) {
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          origX: pos.x,
          origY: pos.y,
          moved: false,
        };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (Math.hypot(dx, dy) >= 6) {
          drag.moved = true;
        }
        if (drag.moved) {
          setPos(clampPosition(drag.origX + dx, drag.origY + dy));
        }
      }}
      onPointerUp={(e) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        setDragging(false);
        dragRef.current = null;

        if (!drag.moved) {
          pickRandomMood();
        } else {
          try {
            const finalPos = clampPosition(
              drag.origX + (e.clientX - drag.startX),
              drag.origY + (e.clientY - drag.startY),
            );
            localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(finalPos));
          } catch {
            // ignore
          }
        }
      }}
      onPointerCancel={() => {
        setDragging(false);
        dragRef.current = null;
      }}
      title="Bấm để đổi biểu cảm · Kéo thả để di chuyển Pengu"
    >
      {/* Playful archival speech bubble on click */}
      {speech && (
        <div className="pointer-events-none absolute right-0 bottom-full mb-2 w-max max-w-[220px] border border-hairline bg-surface px-2.5 py-1.5 font-sans text-xs font-medium text-ink shadow-md">
          {speech}
        </div>
      )}

      {/* Subtle hide button on hover */}
      <button
        type="button"
        data-hide-buddy="true"
        onClick={(e) => {
          e.stopPropagation();
          toggleHidden(true);
        }}
        aria-label="Thu gọn Pengu"
        className="absolute -top-1.5 -right-1.5 z-10 grid h-5 w-5 place-items-center border border-hairline bg-surface font-mono text-[11px] text-ink-secondary opacity-0 transition hover:border-vermilion hover:text-ink group-hover:opacity-100"
      >
        ×
      </button>

      <div className="grid h-full w-full place-items-center drop-shadow-[0_6px_14px_rgba(0,0,0,0.28)] transition-transform duration-150 active:scale-95">
        <PenguMascot
          variant={currentMood.variant}
          size={BUDDY_SIZE}
          animate={!dragging}
        />
      </div>
    </div>
  );
}
