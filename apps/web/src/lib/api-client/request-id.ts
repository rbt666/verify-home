/**
 * 生成客户端侧 requestId，随请求头 `X-Request-Id` 透传给后端，
 * 便于把前端一次操作和后端日志/错误里的 requestId 串起来。
 */
export function generateRequestId(): string {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto && typeof globalCrypto.randomUUID === "function") {
    return `req_${globalCrypto.randomUUID()}`;
  }
  const rand = Math.random().toString(16).slice(2);
  return `req_${Date.now().toString(16)}${rand}`;
}
