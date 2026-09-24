import type { Metadata } from "next";
import { StudyView } from "@/components/views/study";

export const metadata: Metadata = { title: "Estudio" };

export default function Page() {
  return <StudyView />;
}
