import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/pahchaan",
  output: "standalone",
  // Keep Webpack development output separate from existing Turbopack builds.
  distDir: process.env.NODE_ENV === "development" ? ".next-webpack" : ".next",
  turbopack: { root: process.cwd() },
  allowedDevOrigins: ["127.0.0.1"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
      }
    ]
  },
  async headers() {
    const headers = [
      {key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet"},
      {key: "Referrer-Policy", value: "no-referrer"},
      {key: "Cache-Control", value: "private, no-store, max-age=0"},
      {key: "X-Content-Type-Options", value: "nosniff"},
    ];
    return ["/verify/:path*", "/certificates/:path*", "/api/certificate-verification/:path*", "/api/certificates/:path*"].map(source => ({source, headers}));
  },
  async redirects() {
    return [
      {
        source: "/signIn",
        destination: "/login",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
