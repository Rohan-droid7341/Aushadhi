// Owner: Rohan (P2 / customer build configuration)
import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@sasta/contracts", "@sasta/ui-tokens"],
  poweredByHeader: false,
  experimental: { cpus: 2 },
  webpack(config, { dev }) {
    // Exclude fixture bytes, not just their runtime use, from production bundles.
    if (!dev) config.resolve.alias["@sasta/contracts/fixtures"] = false;
    return config;
  },
};
export default config;
