"use client";

/**
 * Segmented step track for the live scan: one segment per checklist
 * category, filled in step order as the overall 0-100 progress advances -
 * a finished segment turns emerald, the running one fills sky-blue.
 * Decorative companion to the category tiles below it and to the
 * role="progressbar" bar above: it only visualizes the same real progress
 * value, segment ranges must match the tile thresholds in scanner-page.
 */
export function ScanStepProgress({
  progress,
  steps,
}: {
  progress: number;
  /** progress-percent ranges [from, to] per category, in scan order */
  steps: readonly { from: number; to: number }[];
}) {
  return (
    <div className="flex gap-1.5" aria-hidden>
      {steps.map((s, i) => {
        const fill = Math.min(100, Math.max(0, ((progress - s.from) / (s.to - s.from)) * 100));
        const done = fill >= 100;
        return (
          <div key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
              style={{
                width: `${fill}%`,
                background: done
                  ? "linear-gradient(90deg, #10b981, #34d399)"
                  : "linear-gradient(90deg, #0ea5e9, #38bdf8)",
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
