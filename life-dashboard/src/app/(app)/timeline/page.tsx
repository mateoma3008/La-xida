import type { Metadata } from "next";
import { Suspense } from "react";
import { TimelineView } from "@/components/views/timeline";

export const metadata: Metadata = { title: "Timeline" };

export default function Page() {
  return (
    <Suspense>
      <TimelineView />
    </Suspense>
  );
}
