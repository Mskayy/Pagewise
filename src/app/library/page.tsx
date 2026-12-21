import type { Metadata } from "next";
import { LibraryView } from "@/components/screens/LibraryView";

export const metadata: Metadata = {
  title: "Study Library",
};

export default function LibraryPage() {
  return <LibraryView />;
}
