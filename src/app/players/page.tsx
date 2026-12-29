import type { Metadata } from "next";
import { PlayersView } from "@/components/views/PlayersView";

export const metadata: Metadata = { title: "Players" };

export default function PlayersPage() {
  return <PlayersView />;
}
