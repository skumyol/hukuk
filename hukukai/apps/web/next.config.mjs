/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  transpilePackages: ["@hukukai/ui", "@hukukai/domain", "@hukukai/contracts", "pdfjs-dist"],
};

export default nextConfig;
