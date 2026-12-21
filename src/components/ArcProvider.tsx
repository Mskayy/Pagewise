"use client";

import { useEffect, type ReactNode } from "react";

export function ArcProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void import("@arclux/arc-ui/register");
  }, []);

  return <>{children}</>;
}
