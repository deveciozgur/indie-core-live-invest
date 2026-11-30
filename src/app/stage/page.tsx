import type { Metadata } from "next";
import { StageApp } from "@/components/stage/stage-app";

export const metadata: Metadata = {
  title: "Sahne — Indie Core Demo Day",
  robots: { index: false, follow: false },
};

export default function StagePage() {
  return <StageApp />;
}
