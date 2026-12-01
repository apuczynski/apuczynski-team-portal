"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  DAYS,
  DAY_NAMES,
  GRID_END_HOUR,
  GRID_START_HOUR,
  daySlots,
  formatHour,
  hourSlots,
  slotOf,
} from "@/lib/schedule";

type Props = {
  selected: Set<number>;
  /** Turn a group of slots on or off. */
  onPaint: (slots: number[], on: boolean) => void;
};

type Gesture = {
  pointerId: number;
  startX: number;
  startY: number;
  startSlot: number;
  mode: "pending" | "paint";
  value: boolean;
  touched: Set<number>;
  lastX: number;
  lastY: number;
};

const SLOP = 6; // px of movement before a touch counts as a drag
const EDGE_TOP = 80; // px from the top/bottom of the screen where dragging auto-scrolls
const EDGE_BOTTOM = 120; // taller, to clear the save bar

/**
 * Tap an hour to toggle it, or drag in any direction to fill several.
 * The page scrolls when you swipe the times column (or anywhere outside the grid),
 * and auto-scrolls while you drag near the top or bottom of the screen.
 * Tap a day or a time to fill that whole column or row.
 */
export function AvailabilityGrid({ selected, onPaint }: Props) {
  const gesture = useRef<Gesture | null>(null);
  // Recently changed cells get a little pop; order sets the wave delay.
  const [popping, setPopping] = useState<Map<number, number>>(new Map());
  const popTimer = useRef<number | undefined>(undefined);

  const scrollRaf = useRef<number | undefined>(undefined);
  const gridRef = useRef<HTMLDivElement>(null);
  const paintRef = useRef<(slots: number[], on: boolean) => void>(() => {});

  useEffect(
    () => () => {
      window.clearTimeout(popTimer.current);
      if (scrollRaf.current) cancelAnimationFrame(scrollRaf.current);
    },
    [],
  );

  function paint(slots: number[], on: boolean) {
    const changed = slots.filter((s) => selected.has(s) !== on);
    if (changed.length === 0) return;
    onPaint(changed, on);
    try {
      navigator.vibrate?.(changed.length > 1 ? 12 : 6);
    } catch {
      /* no haptics here */
    }
    if (on) {
      setPopping((prev) => {
        const next = new Map(prev);
        changed.forEach((s, i) => next.set(s, slots.length > 1 ? i : 0));
        return next;
      });
      window.clearTimeout(popTimer.current);
      popTimer.current = window.setTimeout(() => setPopping(new Map()), 600);
    }
  }

  useEffect(() => {
    paintRef.current = paint;
  });

  /** While dragging near the screen edge, keep scrolling and painting under the finger. */
  function autoScroll() {
    const g = gesture.current;
    if (!g || g.mode !== "paint") {
      scrollRaf.current = undefined;
      return;
    }
    const h = window.innerHeight;
    let dy = 0;
    if (g.lastY > h - EDGE_BOTTOM) dy = Math.min(16, ((g.lastY - (h - EDGE_BOTTOM)) / EDGE_BOTTOM) * 16 + 3);
    else if (g.lastY < EDGE_TOP) dy = -Math.min(16, ((EDGE_TOP - g.lastY) / EDGE_TOP) * 16 + 3);
    // Stop once the end of the grid is on screen.
    const rect = gridRef.current?.getBoundingClientRect();
    if (rect && dy > 0 && rect.bottom <= h - EDGE_BOTTOM + 20) dy = 0;
    if (rect && dy < 0 && rect.top >= EDGE_TOP - 20) dy = 0;
    if (dy !== 0) {
      window.scrollBy(0, dy);
      const s = slotAt(g.lastX, g.lastY);
      if (s !== null && !g.touched.has(s)) {
        g.touched.add(s);
        paintRef.current([s], g.value);
      }
    }
    scrollRaf.current = requestAnimationFrame(autoScroll);
  }

  function startPainting(g: Gesture) {
    g.mode = "paint";
    paint([g.startSlot], g.value);
    if (!scrollRaf.current) scrollRaf.current = requestAnimationFrame(autoScroll);
  }

  const toggleGroup = (slots: number[]) => {
    const allOn = slots.every((s) => selected.has(s));
    paint(slots, !allOn);
  };

  const slotAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
    return el ? Number(el.dataset.slot) : null;
  };

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-slot]");
    if (!cell || (e.pointerType === "mouse" && e.button !== 0)) return;
    const s = Number(cell.dataset.slot);
    const g: Gesture = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startSlot: s,
      mode: "pending",
      value: !selected.has(s),
      touched: new Set([s]),
      lastX: e.clientX,
      lastY: e.clientY,
    };
    gesture.current = g;
    if (e.pointerType === "mouse") {
      // Mouse paints immediately; drag keeps painting.
      e.preventDefault();
      startPainting(g);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (e.pointerType === "mouse" && e.buttons === 0) {
      gesture.current = null; // button was released outside the grid
      return;
    }
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    if (g.mode === "pending") {
      const moved = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
      if (moved <= SLOP) return;
      startPainting(g);
    }
    const s = slotAt(e.clientX, e.clientY);
    if (s !== null && !g.touched.has(s)) {
      g.touched.add(s);
      paint([s], g.value);
    }
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.pointerId !== e.pointerId) return;
    if (g.mode === "pending") paint([g.startSlot], g.value); // a tap
  }

  const hours: number[] = [];
  for (let h = GRID_START_HOUR; h < GRID_END_HOUR; h++) hours.push(h);

  const dayTotals = DAYS.map((_, d) => hours.filter((h) => selected.has(slotOf(d, h))).length);

  return (
    <div
      ref={gridRef}
      className="week-grid week-grid--edit"
      role="group"
      aria-label="Weekly availability"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (gesture.current = null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div />
      {DAYS.map((d, i) => (
        <button
          key={d}
          type="button"
          className="week-head"
          onClick={() => toggleGroup(daySlots(i, GRID_START_HOUR, GRID_END_HOUR))}
          aria-label={`Fill or clear all of ${DAY_NAMES[i]}`}
        >
          <span className="block">{d}</span>
          <span className={`day-total ${dayTotals[i] ? "has" : ""}`}>{dayTotals[i] ? `${dayTotals[i]}h` : "–"}</span>
        </button>
      ))}

      {hours.map((h) => (
        <Fragment key={h}>
          <button
            type="button"
            className="week-hour"
            onClick={() => toggleGroup(hourSlots(h))}
            aria-label={`Fill or clear ${formatHour(h)} every day`}
          >
            {formatHour(h)}
          </button>
          {DAYS.map((_, d) => {
            const s = slotOf(d, h);
            const on = selected.has(s);
            const order = popping.get(s);
            return (
              <button
                key={s}
                type="button"
                data-slot={s}
                className={`week-cell${order !== undefined ? " pop" : ""}`}
                style={order !== undefined ? ({ "--i": order } as CSSProperties) : undefined}
                aria-pressed={on}
                aria-label={`${DAY_NAMES[d]} ${formatHour(h)} to ${formatHour(h + 1)}`}
                onClick={(e) => {
                  // Pointers are handled above; this is for keyboard users.
                  if (e.detail === 0) paint([s], !on);
                }}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
