"use client";

import { Fragment } from "react";
import { DAYS, DAY_NAMES, formatHour, slotOf } from "@/lib/schedule";

type Props = {
  /** slot → ids of reps free then */
  freeBySlot: Map<number, string[]>;
  total: number;
  startHour: number;
  endHour: number;
  selectedSlot: number | null;
  onSelect: (slot: number | null) => void;
  /** When showing one rep, cells are just on/off. */
  singleRep?: boolean;
};

/** The team's combined week. Darker = more reps free. Tap an hour to see who. */
export function TeamChart({ freeBySlot, total, startHour, endHour, selectedSlot, onSelect, singleRep }: Props) {
  let max = 0;
  freeBySlot.forEach((ids) => (max = Math.max(max, ids.length)));

  const hours: number[] = [];
  for (let h = startHour; h < endHour; h++) hours.push(h);

  return (
    <div>
      <div className="week-grid team-chart" role="grid" aria-label="Team availability by hour">
        <div />
        {DAYS.map((d, i) => (
          <div key={d} className="week-head" title={DAY_NAMES[i]}>
            {d}
          </div>
        ))}
        {hours.map((h) => (
          <Fragment key={h}>
            <div className="week-hour">{formatHour(h)}</div>
            {DAYS.map((_, d) => {
              const s = slotOf(d, h);
              const n = freeBySlot.get(s)?.length ?? 0;
              const lvl = n === 0 ? 0 : singleRep ? 3 : Math.max(1, Math.ceil((n / max) * 4));
              const label = singleRep
                ? `${DAY_NAMES[d]} ${formatHour(h)}: ${n ? "free" : "not free"}`
                : `${DAY_NAMES[d]} ${formatHour(h)} to ${formatHour(h + 1)}: ${n} of ${total} free`;
              return (
                <button
                  key={s}
                  type="button"
                  className={`week-cell lvl-${lvl} ${selectedSlot === s ? "is-selected" : ""}`}
                  aria-label={label}
                  aria-pressed={undefined}
                  onClick={() => onSelect(selectedSlot === s ? null : s)}
                >
                  {!singleRep && n > 0 ? n : ""}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      {!singleRep && max > 0 && (
        <div className="flex items-center gap-2 mt-3 text-xs text-muted pl-[3.3rem]">
          <span>Fewer free</span>
          {[1, 2, 3, 4].map((l) => (
            <span key={l} className={`week-cell lvl-${l} !h-3.5 w-6 inline-block`} aria-hidden />
          ))}
          <span>More free</span>
        </div>
      )}
    </div>
  );
}
