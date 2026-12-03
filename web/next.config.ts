import type { NextConfig } from "next";
import os from "node:os";

// Automatically detect all local IPv4 addresses so any device on the network can access without dev resource blocking
const localIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((iface): iface is os.NetworkInterfaceInfo => Boolean(iface && iface.family === 'IPv4'))
  .map((iface) => iface.address);

const allowedDevOrigins = Array.from(
  new Set([
    'localhost',
    'localhost:3000',
    '127.0.0.1',
    '127.0.0.1:3000',
    '192.168.1.63',
    '192.168.1.63:3000',
    '192.168.1.43',
    '192.168.1.43:3000',
    ...localIps,
    ...localIps.map((ip) => `${ip}:3000`),
  ])
);

const nextConfig: NextConfig = {
  allowedDevOrigins,
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://127.0.0.1:4000/api/:path*',
      },
    ];
  },
};

export default nextConfig;

