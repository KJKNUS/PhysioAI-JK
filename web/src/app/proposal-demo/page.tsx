import type { Metadata } from "next";
import { ProposalDemo } from "./proposal-demo";

export const metadata: Metadata = {
  title: "PhysioAI | Proposal demonstration",
  description: "A focused technical prototype demonstrating webcam pose tracking and exercise feedback.",
  robots: { index: false, follow: false },
};

export default function ProposalDemoPage() {
  return <ProposalDemo />;
}
