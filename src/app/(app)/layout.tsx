import { AppShell } from "@/components/shell/AppShell";

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
