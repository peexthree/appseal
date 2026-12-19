"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Lang } from "@/lib/scanner/types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Sparkles, X } from "@/components/icons/appseal-icons";

const D = {
  eyebrow: { ru: "Быстрый отзыв", en: "Quick feedback" },
  title: { ru: "Как вам проверка?", en: "How was the scan?" },
  subtitle: {
    ru: "Пара слов о результате поможет другим разработчикам. Без email — только никнейм.",
    en: "A few words about your result help other developers. No email — just a nickname.",
  },
  ratingLabel: { ru: "Оценка", en: "Rating" },
  ratingBtn: { ru: "Оценить на {n} из 5", en: "Rate {n} out of 5" },
  nameLabel: { ru: "Никнейм", en: "Nickname" },
  namePh: { ru: "например, alex_dev", en: "e.g. alex_dev" },
  hostLabel: { ru: "Проверенный домен", en: "Scanned domain" },
  bodyLabel: { ru: "Ваш отзыв", en: "Your review" },
  bodyPh: {
    ru: "Что нашли, что понравилось или что можно улучшить?",
    en: "What did you find, like, or want improved?",
  },
  bodyHint: { ru: "От 10 до 500 символов", en: "10 to 500 characters" },
  consentLabel: {
    ru: "Согласен на публикацию никнейма, оценки и текста на странице отзывов",
    en: "I agree to publish my nickname, rating and text on the reviews page",
  },
  hintName: { ru: "Укажите никнейм (от 2 символов)", en: "Enter a nickname (at least 2 chars)" },
  hintRating: { ru: "Выберите оценку от 1 до 5 звёзд", en: "Pick a rating from 1 to 5 stars" },
  hintBody: { ru: "Напишите хотя бы 10 символов", en: "Write at least 10 characters" },
  hintConsent: {
    ru: "Нужно согласие на публикацию отзыва",
    en: "Please confirm publication consent",
  },
  submitBtn: { ru: "Отправить отзыв", en: "Send review" },
  sending: { ru: "Отправляем...", en: "Sending..." },
  laterBtn: { ru: "Не сейчас", en: "Not now" },
  closeBtn: { ru: "Закрыть", en: "Close" },
  okTitle: { ru: "Спасибо за отзыв!", en: "Thanks for your review!" },
  okMsg: {
    ru: "Отзыв отправлен на короткую проверку и скоро появится на витрине.",
    en: "Your review is queued for a quick check and will appear on the reviews page soon.",
  },
  rateMsg: {
    ru: "Слишком много отзывов за сегодня — попробуйте завтра.",
    en: "Too many reviews today — please try again tomorrow.",
  },
  downMsg: {
    ru: "Отзывы временно недоступны.",
    en: "Reviews are temporarily unavailable.",
  },
  netMsg: {
    ru: "Не удалось отправить отзыв. Проверьте соединение.",
    en: "Could not send review. Check your connection.",
  },
} as const;

type Status = "idle" | "sending" | "ok" | "rate" | "down" | "net";

export function ReviewPromptModal({
  open,
  onClose,
  onSubmitted,
  host,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
  host: string;
  lang: Lang;
}) {
  const tr = (k: keyof typeof D) => D[k][lang];

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(true);
  const [website, setWebsite] = useState("");
  const [hint, setHint] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nick = name.trim();
    const body = text.trim();
    if (rating < 1 || rating > 5) {
      setHint(tr("hintRating"));
      return;
    }
    if (nick.length < 2 || nick.length > 40) {
      setHint(tr("hintName"));
      return;
    }
    if (body.length < 10) {
      setHint(tr("hintBody"));
      return;
    }
    if (!consent) {
      setHint(tr("hintConsent"));
      return;
    }

    setHint("");
    setStatus("sending");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: nick,
          rating,
          host,
          body,
          lang,
          consent,
          website,
        }),
      });
      if (res.ok) {
        setStatus("ok");
        onSubmitted?.();
        return;
      }
      if (res.status === 429) {
        setStatus("rate");
        return;
      }
      if (res.status === 503) {
        setStatus("down");
        return;
      }
      setStatus("net");
    } catch {
      setStatus("net");
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04070e]/75 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1120] p-6 shadow-2xl shadow-black/60">
        {/* Subtle top accent glow */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-sky-500/15 blur-3xl"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label={tr("closeBtn")}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>

        {status === "ok" ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
            </div>
            <h3 id="review-modal-title" className="font-display mt-4 text-xl font-bold text-white">
              {tr("okTitle")}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{tr("okMsg")}</p>
            <Button
              onClick={onClose}
              className="mt-6 w-full bg-sky-400 font-bold text-[#090d16] hover:bg-sky-300"
            >
              {tr("closeBtn")}
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="relative space-y-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-400">
                <Sparkles className="h-3.5 w-3.5" />
                {tr("eyebrow")}
              </p>
              <h3 id="review-modal-title" className="font-display mt-1.5 text-xl font-extrabold text-white">
                {tr("title")}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{tr("subtitle")}</p>
            </div>

            {/* Honeypot */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            {/* Star Rating */}
            <div>
              <span className="block text-xs font-semibold text-slate-300">{tr("ratingLabel")}</span>
              <div className="mt-1.5 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    onMouseEnter={() => setHoverRating(n)}
                    onMouseLeave={() => setHoverRating(0)}
                    aria-label={tr("ratingBtn").replace("{n}", String(n))}
                    className={`rounded-lg p-1.5 text-2xl leading-none transition-transform hover:scale-110 ${
                      n <= activeStars ? "text-amber-400" : "text-slate-600"
                    }`}
                  >
                    ★
                  </button>
                ))}
                <span className="ml-2 font-mono text-xs font-bold text-slate-400">{rating}/5</span>
              </div>
            </div>

            {/* Nickname + Host */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="rev-modal-name" className="block text-xs font-semibold text-slate-300">
                  {tr("nameLabel")}
                </label>
                <Input
                  id="rev-modal-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("namePh")}
                  maxLength={40}
                  className="mt-1 border-slate-700 bg-[#060911] text-sm text-slate-100 placeholder:text-slate-600"
                />
              </div>
              <div>
                <label htmlFor="rev-modal-host" className="block text-xs font-semibold text-slate-300">
                  {tr("hostLabel")}
                </label>
                <Input
                  id="rev-modal-host"
                  value={host}
                  readOnly
                  className="mt-1 border-slate-800 bg-[#060911]/60 font-mono text-xs text-slate-400"
                />
              </div>
            </div>

            {/* Review Body */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="rev-modal-body" className="block text-xs font-semibold text-slate-300">
                  {tr("bodyLabel")}
                </label>
                <span className="text-[11px] text-slate-500">{text.trim().length}/500</span>
              </div>
              <textarea
                id="rev-modal-body"
                rows={3}
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={tr("bodyPh")}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#060911] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>

            {/* Consent */}
            <label className="flex items-start gap-2.5 text-xs leading-snug text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#060911] accent-sky-400"
              />
              <span>{tr("consentLabel")}</span>
            </label>

            {/* Validation / Server errors */}
            {hint && <p className="text-xs font-medium text-amber-400">{hint}</p>}
            {status === "rate" && <p className="text-xs font-medium text-amber-400">{tr("rateMsg")}</p>}
            {status === "down" && <p className="text-xs font-medium text-red-400">{tr("downMsg")}</p>}
            {status === "net" && <p className="text-xs font-medium text-red-400">{tr("netMsg")}</p>}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                className="text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                {tr("laterBtn")}
              </Button>
              <Button
                type="submit"
                disabled={status === "sending"}
                className="bg-sky-400 font-bold text-[#090d16] hover:bg-sky-300 shadow-lg shadow-sky-500/20"
              >
                {status === "sending" ? tr("sending") : tr("submitBtn")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
