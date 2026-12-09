import ridges from "@/brand/ridges-wide.svg";
import { TEAM_NAME } from "@/lib/config";
import { Mark } from "./Mark";

/** The foggy-ridges house illustration. Place inside a `.ridges` block (adds the pine veil). */
export function RidgesArt({ position = "center" }: { position?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="ridges-art" src={ridges.src} alt="" aria-hidden style={{ objectPosition: position }} />
  );
}

/** Mark + wordmark, for headers. Snow on pine. */
export function BrandLockup({ className = "" }: { className?: string }) {
  return (
    <span className={`brand-lockup ${className}`}>
      <Mark title={TEAM_NAME} />
      <span aria-hidden>{TEAM_NAME}</span>
    </span>
  );
}

export const ridgesSrc: string = ridges.src;
