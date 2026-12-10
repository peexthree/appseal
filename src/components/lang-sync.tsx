"use client";

import { useEffect } from "react";
import { useLang } from "@/lib/use-lang";

/** keeps <html lang> in step with the visible UI language: the root layout
 *  ships lang="ru" (reading request headers there would opt every route -
 *  including the ISR registry pages - out of static generation), so the
 *  chosen language is stamped onto the document after hydration instead.
 *  Crawlers that render JS (Google) see the correct lang; no-JS visitors
 *  get the RU default, same as before. */
export function LangSync() {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
