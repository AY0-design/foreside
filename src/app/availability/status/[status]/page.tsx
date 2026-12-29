import type { Metadata } from "next";
import { AvailabilityView } from "@/components/views/AvailabilityView";

export const metadata: Metadata = { title: "Availability" };

/** Serves /availability?status=… (see the rewrites in next.config.ts). */
export const generateStaticParams = async () => ["doubtful", "injured", "suspended"].map((status) => ({ status }));
export const dynamicParams = false;

export default async function AvailabilityStatusPage({ params }: PageProps<"/availability/status/[status]">) {
  return <AvailabilityView status={(await params).status} />;
}
