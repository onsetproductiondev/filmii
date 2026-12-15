import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import ResetScroll from "@/components/ui/reset-scroll";

// Cabinet Grotesk (Fontshare, self-hosted in ./fonts)
// Regular = descriptions/body, Medium = headings, Bold = buttons/strong text, Black = logo
const cabinetGrotesk = localFont({
  src: [
    { path: "./fonts/CabinetGrotesk-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/CabinetGrotesk-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/CabinetGrotesk-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/CabinetGrotesk-Black.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-cabinet",
  display: "swap",
  preload: true,
});

// Small labels, counters, "ONSET / 01" style metadata
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

// The signature: one italic serif word inside each big heading
const instrumentSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
  preload: true,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0A0A",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://onsetproduction.netlify.app"),
  title: "onsetproduction | Music. EP. On-Set. — Shoot. Rent. Create.",
  description:
    "Ultra-modern film production studio & equipment rental platform for high-energy music videos, EPs, commercials, and cinema gear rentals.",
  keywords: [
    "film production",
    "music video director",
    "EP visualizer",
    "camera rental",
    "cinema gear rental",
    "onsetproduction",
    "ARRI Alexa Mini LF",
    "RED V-Raptor",
  ],
  authors: [{ name: "onsetproduction" }],
  openGraph: {
    title: "onsetproduction | Music. EP. On-Set.",
    description: "Cinematic film production & professional cinema gear rental studio.",
    url: "https://onsetproduction.netlify.app",
    siteName: "onsetproduction",
    images: [
      {
        url: "https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?q=80&w=1200&auto=format&fit=crop",
        width: 1200,
        height: 630,
        alt: "onsetproduction studio",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "onsetproduction | Music. EP. On-Set.",
    description: "Cinematic film production & professional cinema gear rental studio.",
    images: ["https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?q=80&w=1200&auto=format&fit=crop"],
  },
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${cabinetGrotesk.variable} ${jetbrainsMono.variable} ${instrumentSerif.variable} dark`}>
      <body className="bg-black text-white font-sans antialiased">
        <ResetScroll />
        {children}
      </body>
    </html>
  );
}