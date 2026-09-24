import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsView } from "@/components/views/settings";

export const metadata: Metadata = { title: "Configuración" };

export default function Page() {
  return (
    <Suspense>
      <SettingsView />
    </Suspense>
  );
}
