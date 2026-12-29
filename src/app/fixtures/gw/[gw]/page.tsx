import type { Metadata } from "next";
import { FixturesView } from "@/components/views/FixturesView";

export const metadata: Metadata = { title: "Fixtures" };

/** Serves /fixtures?gw=N (see the rewrites in next.config.ts). Rendered on first visit, then cached. */
export const generateStaticParams = async () => [];

export default async function FixturesGameweekPage({ params }: PageProps<"/fixtures/gw/[gw]">) {
  return <FixturesView requested={Number((await params).gw)} />;
}
