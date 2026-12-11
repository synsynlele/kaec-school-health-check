import type { Metadata } from "next";
import { KaecHqEntrance } from "@/components/khpos/KaecHqEntrance";

export const metadata: Metadata = {
  title: "KAEC HQ entrance",
  description: "The entrance for authorised KAEC-NG executives and Pathfinders.",
  robots: { index: false, follow: false },
};

export default function KaecHqEntrancePage() {
  return <KaecHqEntrance dedicated />;
}
