import type { Metadata } from "next";
import StylingClient from "./StylingClient";

export const metadata: Metadata = {
  alternates: {
    canonical: "/booking/styling",
  },
  title: "Event Styling & Decoration | REIS Event Services",
  description:
    "Discover professional event styling and decoration by REIS Event Services. Explore completed projects and submit your event styling request.",
};

export default function StylingPage() {
  return <StylingClient />;
}
