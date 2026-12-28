/** @type {import('next').NextConfig} */
const nextConfig = {
  // optional: lets a second dev server run beside the main one without sharing .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default nextConfig;
