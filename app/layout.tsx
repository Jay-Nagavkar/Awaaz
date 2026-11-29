import type { Metadata } from "next";
import { Noto_Sans, Plus_Jakarta_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";

/**
 * Noto Sans: covers Latin, Devanagari (Hindi + Marathi) in a single font.
 * Critical for crisp native-script rendering of citizen voice prompts.
 */
const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/**
 * Plus Jakarta Sans: geometric sans-serif for UI chrome, headings, buttons.
 * Clean, modern — matches the premium hackathon aesthetic.
 */
const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

/**
 * Instrument Serif: elegant italic serif for accent labels and sub-headlines.
 * Used for small italicized taglines, e.g. "e.g." style notes.
 */
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Awaaz — Civic Accountability & Closure Auditor",
  description:
    "Voice-first civic grievance platform. File complaints in Hindi, Marathi, or English. Track real closure — not officer claims.",
  keywords: ["civic", "grievance", "accountability", "navi mumbai", "awaaz", "voice"],
  openGraph: {
    title: "Awaaz — Your Voice. Your Ward. Real Closure.",
    description: "File civic complaints by voice in Hindi, Marathi, or English. Track whether officers actually fixed issues.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${notoSans.variable} ${plusJakarta.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-[#17130F]">
        {/* Thin blue top accent bar */}
        <div
          className="fixed top-0 left-0 right-0 h-[3px] z-50"
          style={{
            background: "linear-gradient(90deg, #1E40C8 0%, #6C8FEF 50%, #1E40C8 100%)",
          }}
          aria-hidden="true"
        />
        {children}
      </body>
    </html>
  );
}
