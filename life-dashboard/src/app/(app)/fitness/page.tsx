import type { Metadata } from "next";
import { FitnessView } from "@/components/views/fitness";

export const metadata: Metadata = { title: "Fitness" };

export default function Page() {
  return <FitnessView />;
}
