import type { Metadata } from "next";
import { NewsScreen } from "@/features/news/news-screen";

export const metadata: Metadata = { title: "News" };

export default function NewsPage() {
  return <NewsScreen />;
}
