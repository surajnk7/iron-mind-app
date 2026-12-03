import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { PwaHost } from "@/features/pwa/pwa-host";
import { LocationNameRepair } from "@/features/settings/location-name-repair";
import { AppBootstrap } from "@/state/app-bootstrap";
import "./globals.css";

/** Plus Jakarta Sans (OFL), Latin subset, self-hosted so it is precached for offline use. */
const jakarta = localFont({
  src: "./fonts/PlusJakartaSans-Variable.woff2",
  variable: "--font-jakarta",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  title: { default: "Iron Mind", template: "%s · Iron Mind" },
  description: "Build consistency. Show up every day.",
  applicationName: "Iron Mind",
  appleWebApp: { capable: true, title: "Iron Mind", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/art/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/art/brand/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: "/art/brand/apple-touch-icon-180.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7fbfe",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body>
        <AppBootstrap />
        {children}
        <PwaHost />
        <LocationNameRepair />
      </body>
    </html>
  );
}
