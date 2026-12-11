"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Copy-to-clipboard button under the config blocks on /fixes guides (and
 * the /api, /ci, /node snippet pages): the copy icon morphs into a drawn
 * check and the label flips to the copied state for 2s. Reduced-motion
 * users get the same state change without the draw/crossfade.
 */
export function CopyCode({
  code,
  label = "Скопировать конфиг",
  copiedLabel = "Скопировано",
}: {
  code: string;
  label?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard unavailable */
        }
      }}
      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold transition motion-reduce:transition-none ${
        copied
          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-400"
          : "border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 hover:text-sky-300"
      }`}
    >
      <span className="relative inline-flex h-3.5 w-3.5 shrink-0" aria-hidden>
        {/* copy icon: crossfades/scales out when the check takes over */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`absolute inset-0 h-full w-full transition-all duration-200 motion-reduce:transition-none ${
            copied ? "scale-50 opacity-0" : "scale-100 opacity-100"
          }`}
        >
          <rect x="9" y="9" width="12" height="12" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
        {/* check: stroke draws itself in via dashoffset */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`absolute inset-0 h-full w-full transition-opacity duration-200 motion-reduce:transition-none ${
            copied ? "opacity-100" : "opacity-0"
          }`}
        >
          <path
            d="M4 12.5l5 5L20 6.5"
            strokeDasharray="24"
            strokeDashoffset={copied ? 0 : 24}
            className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
          />
        </svg>
      </span>
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </button>
  );
}
