import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "@arclux/arc-ui/base.css";
import "./globals.css";
import { ArcProvider } from "@/components/ArcProvider";
import { MotionProvider } from "@/components/MotionProvider";
import { PagewiseProvider } from "@/context/PagewiseContext";
import { AppShell } from "@/components/AppShell";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Pagewise — University Exam Preparation",
    template: "%s • Pagewise",
  },
  description:
    "Local-first university exam preparation platform with source-grounded MCQ drills, readiness tracking, and weak-topic diagnostics.",
};

export const viewport: Viewport = {
  themeColor: "#161618",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="antialiased selection:bg-[#d4f160] selection:text-[#161618]">
        <ArcProvider>
          <MotionProvider>
            <PagewiseProvider>
              <AppShell>{children}</AppShell>
            </PagewiseProvider>
          </MotionProvider>
        </ArcProvider>
      </body>
    </html>
  );
}
