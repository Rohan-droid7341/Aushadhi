// Owner: Vinayak (P4 / independent shop deployment)
import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@sasta/contracts", "@sasta/ui-tokens"],
  poweredByHeader: false,
  experimental: { cpus: 2 },
};
export default config;
