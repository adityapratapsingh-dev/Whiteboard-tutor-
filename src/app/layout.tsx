import type { Metadata, Viewport } from "next";
import { Caveat, Fraunces, Inter } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const hand = Caveat({
  subsets: ["latin"],
  variable: "--font-hand",
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lumen — the AI whiteboard tutor",
  description:
    "Ask anything. Lumen draws it on a live chalkboard, explains it out loud in a natural voice, and builds 3D models you can orbit.",
  applicationName: "Lumen",
  keywords: ["AI tutor", "whiteboard", "3D diagrams", "Groq", "learn anything", "voice tutor"],
  authors: [{ name: "Lumen" }],
  openGraph: {
    title: "Lumen — the AI whiteboard tutor",
    description: "A tutor that draws, speaks, and builds 3D models. Free, open, and powered by Groq.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Lumen — the AI whiteboard tutor",
    description: "A tutor that draws, speaks, and builds 3D models.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070d0b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${hand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
