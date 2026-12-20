/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  webpack(config) {
    if (process.env.CRM_DISABLE_BUILD_CACHE === '1') config.cache = false;
    return config;
  },
};

export default nextConfig;
