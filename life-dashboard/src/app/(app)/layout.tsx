import { AppProviders } from "@/components/shell/providers";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppProviders>{children}</AppProviders>;
}
