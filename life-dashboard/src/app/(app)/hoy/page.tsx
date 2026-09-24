import type { Metadata } from "next";
import { TodayView } from "@/components/views/timeline";

export const metadata: Metadata = { title: "Hoy" };

export default function Page() {
  return <TodayView />;
}
