import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
    output: 'export',
    distDir: 'dist',
    // basePath: '/amazejworld',
    eslint: {
        ignoreDuringBuilds: true,
    },
    trailingSlash: true,
    images: {unoptimized: true},
    typescript: {
        // !! WARN !!
        // Dangerously allow production builds to successfully complete even if
        // your project has type errors.
        // !! WARN !!
        ignoreBuildErrors: true,
    },
};

export default nextConfig;
