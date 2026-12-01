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
};

const SLOP = 8; // px of movement before a touch counts as a swipe

/**
 * Tap an hour to toggle it. Swipe sideways across a row to fill several at once
 * (vertical swipes still scroll the page). Tap a day or a time to fill that whole column or row.
 */
export function AvailabilityGrid({ selected, onPaint }: Props) {
  const gesture = useRef<Gesture | null>(null);
  // Recently changed cells get a little pop; order sets the wave delay.
  const [popping, setPopping] = useState<Map<number, number>>(new Map());
  const popTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(popTimer.current), []);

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
    };
    gesture.current = g;
    if (e.pointerType === "mouse") {
      // Mouse paints immediately; drag keeps painting.
      e.preventDefault();
      g.mode = "paint";
      paint([s], g.value);
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (e.pointerType === "mouse" && e.buttons === 0) {
      gesture.current = null; // button was released outside the grid
      return;
    }
    if (g.mode === "pending") {
      const dx = Math.abs(e.clientX - g.startX);
      const dy = Math.abs(e.clientY - g.startY);
      if (dy > SLOP && dy >= dx) {
        gesture.current = null; // it's a scroll
        return;
      }
      if (dx <= SLOP) return;
      g.mode = "paint";
      paint([g.startSlot], g.value);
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
