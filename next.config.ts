import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { folioUrls } from "./scripts/folio-urls.mjs";

// Static export: the whole app runs in the browser, no server.
const nextConfig = (phase: string): NextConfig => ({
  output: "export",
  // Read by src/folio/files.ts. In development the files are loaded from public/folio as they are.
  env: phase === PHASE_PRODUCTION_BUILD ? { FOLIO_URLS: JSON.stringify(folioUrls()) } : {},
});

export default nextConfig;
