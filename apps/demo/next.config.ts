import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@iqaptcha/core'],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
} satisfies NextConfig;

export default nextConfig;
