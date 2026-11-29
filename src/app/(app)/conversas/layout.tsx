import type { Metadata } from "next";
import { SectionLayout } from "@/components/conversations/SectionLayout";

export const metadata: Metadata = { title: "Conversas" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SectionLayout kind="direct">{children}</SectionLayout>;
}
