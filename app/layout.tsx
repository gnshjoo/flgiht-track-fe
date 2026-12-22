import type { Metadata } from "next";
import { B612 } from "next/font/google";
import { ThemeProvider } from "@/lib/theme-context";
import { LanguageProvider } from "@/lib/i18n-context";
import "./globals.css";

// Airbus's cockpit-display face: the subject's own typeface.
const b612 = B612({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-b612",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Flight Tracker",
  description: "Live aircraft tracking on an interactive map",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" suppressHydrationWarning className={b612.variable}>
      <body className="min-h-screen font-sans">
        <ThemeProvider>
          <LanguageProvider>{children}</LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
