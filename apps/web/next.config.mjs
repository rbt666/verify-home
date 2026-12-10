import { fileURLToPath } from "node:url";

const sharedDistEntry = fileURLToPath(new URL("../../packages/shared/dist/index.js", import.meta.url));
const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const internalApiBaseUrl = (process.env.VERIFY_HOME_INTERNAL_API_BASE_URL ?? "http://127.0.0.1:4000").replace(
  /\/+$/u,
  ""
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 产出只含运行时所需文件的独立服务，生产镜像不必安装整套 Next 依赖。
  output: "standalone",
  outputFileTracingRoot: repositoryRoot,
  // 没有使用 next/image 优化；生产镜像据此去掉了 Web 侧的 sharp。
  images: { unoptimized: true },
  experimental: { proxyClientMaxBodySize: "64mb" },
  turbopack: {
    root: repositoryRoot,
    resolveAlias: {
      "@verify-home/shared": "../../packages/shared/dist/index.js"
    }
  },
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@verify-home/shared": sharedDistEntry
    };
    return config;
  },
  async rewrites() {
    return [
      { source: "/preview/:path*", destination: `${internalApiBaseUrl}/preview/:path*` },
      {
        source: "/api/:path*",
        destination: `${internalApiBaseUrl}/api/:path*`
      }
    ];
  }
  // 私有对象存储通过后端签名 URL 访问，前端不直接拼接地址。
  // 预览页图片使用普通 <img>，暂不启用 next/image 远程域白名单。
};

export default nextConfig;
