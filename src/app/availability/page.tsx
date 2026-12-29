import type { Metadata } from "next";
import { AvailabilityView } from "@/components/views/AvailabilityView";

export const metadata: Metadata = { title: "Availability" };

export default function AvailabilityPage() {
  return <AvailabilityView />;
}
