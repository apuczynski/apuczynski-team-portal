import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { TEAM_NAME } from "@/lib/config";

// MENDIA type: Archivo Expanded (headlines), Archivo (body + italic signature), IBM Plex Mono (labels, data).
const display = localFont({
  src: "../brand/fonts/ArchivoExpanded-Variable.woff2",
  weight: "100 900",
  variable: "--font-display-face",
  display: "swap",
});
const sans = localFont({
  src: [
    { path: "../brand/fonts/Archivo-Variable.woff2", weight: "100 900", style: "normal" },
    { path: "../brand/fonts/Archivo-Italic-Variable.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-sans-face",
  display: "swap",
});
const mono = localFont({
  src: [
    { path: "../brand/fonts/IBMPlexMono-Regular.woff2", weight: "400", style: "normal" },
    { path: "../brand/fonts/IBMPlexMono-Medium.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-mono-face",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${TEAM_NAME} Team Portal`,
  description: `${TEAM_NAME} — crew hub. We move mountains.`,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1E2928",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full antialiased ${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
