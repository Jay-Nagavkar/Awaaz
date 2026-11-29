import type { Metadata } from "next";
import { Noto_Sans } from "next/font/google";
import "./globals.css";

/**
 * Noto Sans: covers Latin, Devanagari (Hindi + Marathi) in a single font.
 * Critical for crisp native-script rendering.
 */
const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Awaaz — Civic Accountability & Closure Auditor",
  description:
    "Voice-first civic grievance platform. File complaints in Hindi, Marathi, or English. Track real closure — not officer claims.",
  keywords: ["civic", "grievance", "accountability", "navi mumbai", "awaaz"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${notoSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
