import type { Metadata } from "next";
import { MatchupsView } from "@/components/views/MatchupsView";

export const metadata: Metadata = { title: "Matchups" };

export default function MatchupsPage() {
  return <MatchupsView />;
}
