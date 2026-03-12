import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

function normalizeApiOrigin(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  const trimmed = value.replace(/\/+$/, '');
  if (trimmed.endsWith('/api')) return trimmed.slice(0, -4);
  return trimmed;
}

const proxiedApiOrigin = normalizeApiOrigin(
  process.env.NEXT_PUBLIC_API_ROOT || process.env.NEXT_PUBLIC_API_URL,
);
const workspaceRoot = fileURLToPath(new URL('.', import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    root: workspaceRoot,
  },
  async rewrites() {
    if (!proxiedApiOrigin) return [];
    return [
      {
        source: '/api/:path*',
        destination: `${proxiedApiOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
