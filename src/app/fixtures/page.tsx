import type { Metadata } from "next";
import { FixturesView } from "@/components/views/FixturesView";

export const metadata: Metadata = { title: "Fixtures" };

export default function FixturesPage() {
  return <FixturesView />;
}
