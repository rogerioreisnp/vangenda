/** @type {import('next').NextConfig} */
const nextConfig = {
  // O sistema não usa next/image. Desligado para não expor /_next/image, que
  // tem falhas graves conhecidas na versão 14.
  images: { unoptimized: true },
}
module.exports = nextConfig
