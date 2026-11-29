import type { Metadata } from "next";
import { SectionLayout } from "@/components/conversations/SectionLayout";

export const metadata: Metadata = { title: "Canais" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SectionLayout kind="channel">{children}</SectionLayout>;
}
