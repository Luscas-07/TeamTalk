"use client";
import { useParams } from "next/navigation";
import { ConversationDetails } from "@/components/conversations/ConversationDetails";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <ConversationDetails key={id} id={id} kind="channel" />;
}
