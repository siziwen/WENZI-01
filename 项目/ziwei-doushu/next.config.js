/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['lunar-javascript'],

  // 本机部署用：DSH 的 Windows ACL 沙箱禁止 Next 以带管道 stdio 起子进程
  // （构建阶段的 `tsc` 检查会直接 spawn EPERM）。
  // 类型错误在 `npm run typecheck`（tsc --noEmit，已通过）里单独把关，
  // 这里只跳过构建期重复检查，不影响运行。
  typescript: { ignoreBuildErrors: true },

  // 开发模式下允许用 127.0.0.1 打开（DSH 侧栏/内嵌浏览器用的是 IP 而不是 localhost，
  // 否则 Next 会拦掉 /_next/hmr 等 dev 资源，页面就只剩首屏、不会 hydrate）。
  allowedDevOrigins: ['127.0.0.1', 'localhost', '192.168.31.101'],
};

module.exports = nextConfig;
