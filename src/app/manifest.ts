import type { MetadataRoute } from "next";

/** Makes Iron Mind installable (spec 9.1: PWA, installable on Android and desktop). Colours match the app canvas. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Iron Mind",
    short_name: "Iron Mind",
    description: "Build consistency. Show up every day.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7fbfe",
    theme_color: "#f7fbfe",
    categories: ["productivity", "lifestyle", "health"],
    icons: [
      { src: "/art/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/art/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/art/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
