"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { SWRConfig } from "swr";
import { Skeleton } from "@/components/ui";
import { fetcher } from "@/lib/api";
import { AppShell } from "./app-shell";
import { UIProvider } from "./ui-context";

const noop = () => () => {};

/**
 * Page content depends on the user's clock and time zone, so it renders on
 * the client only (the server runs in UTC). The shell itself is server-rendered.
 */
function ClientOnly({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-48" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      </div>
    );
  }
  return children;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={{ fetcher, dedupingInterval: 15_000, revalidateOnFocus: true, errorRetryCount: 2 }}>
      <UIProvider>
        <AppShell>
          <ClientOnly>{children}</ClientOnly>
        </AppShell>
      </UIProvider>
    </SWRConfig>
  );
}
