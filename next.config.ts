import type { NextConfig } from "next";

// Server Actions proxy orqasida (masalan preview domeni) Origin tekshiruvi uchun
const extraOrigins = (process.env.SERVER_ACTION_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "500mb",
      allowedOrigins: [
        "localhost:3000",
        "anisdlive-duw5ds.freebuff.site",
        "*.freebuff.site",
        "*.agent37.app",
        ...extraOrigins,
      ],
    },
    optimizePackageImports: ["react", "react-dom"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
  },
};

export default nextConfig;
