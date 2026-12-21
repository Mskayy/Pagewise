import type { Metadata } from "next";
import { PracticeView } from "@/components/screens/PracticeView";

export const metadata: Metadata = {
  title: "Practice",
};

export default function PracticePage() {
  return <PracticeView />;
}
