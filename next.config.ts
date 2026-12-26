import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "exceljs"],
  poweredByHeader: false,
  devIndicators: false,
  distDir: process.env.RECONFLOW_NEXT_DIST_DIR ?? ".next",
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
};

export default nextConfig;
