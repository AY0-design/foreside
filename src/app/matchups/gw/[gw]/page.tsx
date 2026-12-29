import type { Metadata } from "next";
import { MatchupsView } from "@/components/views/MatchupsView";

export const metadata: Metadata = { title: "Matchups" };

/** Serves /matchups?gw=N (see the rewrites in next.config.ts). Rendered on first visit, then cached. */
export const generateStaticParams = async () => [];

export default async function MatchupsGameweekPage({ params }: PageProps<"/matchups/gw/[gw]">) {
  return <MatchupsView requested={Number((await params).gw)} />;
}
