import type { Metadata } from "next";
import { FinanceView } from "@/components/views/finance";

export const metadata: Metadata = { title: "Finanzas" };

export default function Page() {
  return <FinanceView />;
}
