import type { Metadata } from "next";
import { PlayersView } from "@/components/views/PlayersView";

export const metadata: Metadata = { title: "Players" };

/** Serves /players?view=… (see the rewrites in next.config.ts). */
export const generateStaticParams = async () => ["captain", "differentials", "budget"].map((view) => ({ view }));
export const dynamicParams = false;

export default async function PlayersViewPage({ params }: PageProps<"/players/view/[view]">) {
  return <PlayersView view={(await params).view} />;
}
