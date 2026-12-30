import type { CSSProperties, ReactNode } from "react";

/**
 * Batch 30 — reusable glass primitives (Nurse Academy lavender/mint).
 * Presentational only: every value shown comes from the caller, so no
 * component here can invent data. Styling lives in app/globals.css
 * (.glass-* classes); backdrop blur is reserved for floating surfaces.
 */

export function GlassCard({
  children,
  hover = false,
  className = ""
}: {
  children: ReactNode;
  hover?: boolean;
  className?: string;
}) {
  return (
    <div className={`glass-card${hover ? " glass-card-hover" : ""}${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}

export type GlassBadgeTone = "lavender" | "mint" | "pink" | "yellow" | "solid";

export function GlassBadge({
  children,
  tone = "lavender"
}: {
  children: ReactNode;
  tone?: GlassBadgeTone;
}) {
  const toneClass = tone === "lavender" ? "" : ` glass-badge-${tone}`;
  return <span className={`glass-badge${toneClass}`}>{children}</span>;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Real progress only: pass the caller's measured percent. */
export function GlassProgress({ value, label }: { value: number; label: string }) {
  const percent = clampPercent(value);
  return (
    <div
      className="glass-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

export function GlassProgressRing({ value, label }: { value: number; label: string }) {
  const percent = clampPercent(value);
  return (
    <div
      className="glass-progress-ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      style={{ "--glass-ring-value": percent } as CSSProperties}
    >
      <span>{percent}%</span>
    </div>
  );
}

/** Initials avatar stack; `moreLabel` is caller-provided (e.g. "+3"). */
export function GlassAvatarStack({
  initials,
  moreLabel
}: {
  initials: string[];
  moreLabel?: string;
}) {
  if (initials.length === 0 && !moreLabel) return null;
  return (
    <span className="glass-avatar-stack" aria-hidden="true">
      {initials.slice(0, 4).map((initial, index) => (
        <span key={`${initial}-${index}`}>{initial}</span>
      ))}
      {moreLabel ? <span className="glass-avatar-more">{moreLabel}</span> : null}
    </span>
  );
}
