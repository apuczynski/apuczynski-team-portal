"use client";

import { Fragment, useEffect, useRef } from "react";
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

/**
 * Tap an hour to toggle it. Tap a day name or a time to fill/clear that whole column or row.
 * With a mouse you can also click and drag to paint.
 */
export function AvailabilityGrid({ selected, onPaint }: Props) {
  const dragValue = useRef<boolean | null>(null);
  const lastPointer = useRef<string>("");

  useEffect(() => {
    const stop = () => (dragValue.current = null);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, []);

  const hours: number[] = [];
  for (let h = GRID_START_HOUR; h < GRID_END_HOUR; h++) hours.push(h);

  const toggleGroup = (slots: number[]) => {
    const allOn = slots.every((s) => selected.has(s));
    onPaint(slots, !allOn);
  };

  return (
    <div className="week-grid" role="group" aria-label="Weekly availability">
      <div />
      {DAYS.map((d, i) => (
        <button
          key={d}
          type="button"
          className="week-head"
          onClick={() => toggleGroup(daySlots(i, GRID_START_HOUR, GRID_END_HOUR))}
          aria-label={`Fill or clear all of ${DAY_NAMES[i]}`}
        >
          {d}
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
            return (
              <button
                key={s}
                type="button"
                className="week-cell"
                aria-pressed={on}
                aria-label={`${DAY_NAMES[d]} ${formatHour(h)} to ${formatHour(h + 1)}`}
                onPointerDown={(e) => {
                  lastPointer.current = e.pointerType;
                  if (e.pointerType !== "mouse" || e.button !== 0) return;
                  e.preventDefault();
                  dragValue.current = !on;
                  onPaint([s], !on);
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse" && dragValue.current !== null && e.buttons === 1) {
                    onPaint([s], dragValue.current);
                  }
                }}
                onClick={(e) => {
                  // Mouse already handled on pointer-down; this covers taps and the keyboard.
                  if (e.detail !== 0 && lastPointer.current === "mouse") return;
                  onPaint([s], !on);
                }}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
