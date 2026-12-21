import type { Metadata } from "next";
import { ResultsView } from "@/components/screens/ResultsView";

export const metadata: Metadata = {
  title: "Results",
};

export default function ResultsPage() {
  return <ResultsView />;
}
