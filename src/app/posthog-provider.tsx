"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { initAnalytics, trackPageview } from "@/folio/analytics";

export function PostHogProvider() {
  const pathname = usePathname();

  useEffect(() => {
    if (!initAnalytics()) return;
    trackPageview(pathname, window.location.hash, window.location.origin);
    const onHash = () => trackPageview(window.location.pathname, window.location.hash, window.location.origin);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [pathname]);

  return null;
}
