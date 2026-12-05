// Owner: Rohan (P2 / customer build configuration)
import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@sasta/contracts", "@sasta/ui-tokens"],
  poweredByHeader: false,
  experimental: { cpus: 2 },
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    const apiOrigin = (
      process.env.API_INTERNAL_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://127.0.0.1:8000"
    ).replace(/\/+$/, "");
    return [
      {
        source: "/api/backend/:path*",
        destination: `${apiOrigin}/:path*`,
      },
    ];
  },
  webpack(config, { dev }) {
    // Exclude fixture bytes, not just their runtime use, from production bundles.
    if (!dev) config.resolve.alias["@sasta/contracts/fixtures"] = false;
    return config;
  },
};
export default config;
