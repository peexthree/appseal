"use client";

import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Odometer counter: each digit is a column that rolls from 0 to its final
 * digit when scrolled into view (rightmost column first, carry ripples
 * left). SSR and the first client paint show the final formatted value, so
 * search engines and no-JS visitors see the real number; the roll replays
 * once on first view. Reduced-motion users keep the static final value.
 * Color note: pass a solid text color - gradient background-clip:text
 * classes do not paint through the overflow-hidden digit columns.
 */
export function Odometer({
  value,
  locale = "ru-RU",
  suffix = "",
  className,
}: {
  value: number;
  /** Intl locale for thousand separators (ru-RU spaces, en-US commas) */
  locale?: string;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const reduce = useReducedMotion();
  const formatted = new Intl.NumberFormat(locale).format(value);
  // zero-padded twin of the final string: same separators, every digit 0,
  // so the column count never changes mid-roll
  const zeroed = formatted.replace(/\d/g, "0");
  const [display, setDisplay] = useState(formatted);
  const [animateOn, setAnimateOn] = useState(false);

  useEffect(() => {
    if (reduce || !inView) return;
    setAnimateOn(false);
    setDisplay(zeroed);
    // double rAF: let the zero frame paint before the roll starts
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => {
        setAnimateOn(true);
        setDisplay(formatted);
      });
      rafCleanup = () => cancelAnimationFrame(raf2);
    });
    let rafCleanup = () => cancelAnimationFrame(raf1);
    return () => rafCleanup();
  }, [inView, reduce, formatted, zeroed]);

  const digitCount = formatted.replace(/\D/g, "").length;
  let digitFromRight = digitCount;

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">
        {formatted}
        {suffix}
      </span>
      <span aria-hidden className="tabular-nums">
        {display.split("").map((ch, i) => {
          if (ch < "0" || ch > "9") {
            return <span key={i}>{ch}</span>;
          }
          digitFromRight -= 1;
          const digit = Number(ch);
          return (
            <span key={i} className="inline-block h-[1em] overflow-hidden align-baseline leading-none">
              <span
                className="flex flex-col"
                style={{
                  transform: `translateY(-${digit}em)`,
                  transition: animateOn
                    ? `transform 0.9s cubic-bezier(0.22, 1, 0.36, 1) ${digitFromRight * 70}ms`
                    : "none",
                }}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="h-[1em] leading-none">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
        {suffix}
      </span>
    </span>
  );
}
