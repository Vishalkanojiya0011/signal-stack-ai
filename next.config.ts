import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright", "pdf-parse", "exceljs"],
};

export default nextConfig;
