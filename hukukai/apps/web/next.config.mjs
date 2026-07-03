/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@hukukai/ui", "@hukukai/domain", "@hukukai/contracts", "pdfjs-dist"],
};

export default nextConfig;
