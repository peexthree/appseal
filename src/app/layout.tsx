import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { YandexMetrika } from "@/components/yandex-metrika";
import { CookieConsent } from "@/components/cookie-consent";
import { VisibilityPause } from "@/components/visibility-pause";
import { LangSync } from "@/components/lang-sync";

// one sans family for body and display (Manrope was a near-invisible visual
// double of Inter that still shipped its own woff2 per subset)
const inter = Inter({
  variable: "--font-body",
  subsets: ["latin", "cyrillic"],
});
const jet = JetBrains_Mono({
  variable: "--font-code",
  subsets: ["latin", "cyrillic"],
});

// theme-color mirrors the body background (#090d16, globals.css): the mobile
// browser chrome blends into the page instead of flashing a default bar
// color - a meta hint only, nothing on the page itself changes
export const viewport: Viewport = {
  themeColor: "#090d16",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://appseal.online"),
  title: "AppSeal - техосмотр для приложений, собранных с ИИ",
  description:
    "AppSeal сканирует живое приложение на утечки секретов, открытые базы, дырявые админки и признаки заброшенности. Оценка A+-E и бейдж доверия за минуту.",
  keywords: ["appseal", "vibe coding", "security scanner", "trust badge", "техосмотр приложений"],
  authors: [{ name: "AppSeal" }],
  icons: {
    icon: [
      { url: "/ico.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
      { url: "/ico.png", sizes: "256x256", type: "image/png" },
    ],
    shortcut: "/ico.svg",
    apple: [
      // same bytes as /apple-touch-icon.png - one file, two consumers
      // (metadata link + the iOS auto-request path)
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/site.webmanifest",
  openGraph: {
    title: "AppSeal - техосмотр для приложений, собранных с ИИ",
    description:
      "AppSeal сканирует живое приложение на утечки секретов, открытые базы, дырявые админки и признаки заброшенности. Оценка A+-E и бейдж доверия за минуту.",
    type: "website",
    images: ["/OG1.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "AppSeal - техосмотр для приложений, собранных с ИИ",
    description:
      "AppSeal сканирует живое приложение на утечки секретов, открытые базы, дырявые админки и признаки заброшенности. Оценка A+-E и бейдж доверия за минуту.",
    images: ["/OG1.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className="dark" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jet.variable} antialiased`}
      >
        {children}
        <LangSync />
        <Toaster />
        <VisibilityPause />
        <Analytics />
        <YandexMetrika />
        <CookieConsent />
      </body>
    </html>
  );
}
