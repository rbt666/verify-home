# 网页预览发布

下文以 `https://verify.example.com` 代表你的部署地址。所有交付统一使用响应中的 `previewUrl`。

## 凭据

项目专用 Bearer Token 必须含 `web-preview:write`，原截图 Token 无此权限。
管理员使用现有 bootstrap 凭据签发（不要把 bootstrap 凭据给调用方）：

```bash
curl --fail-with-body -X POST "$APP_URL/api/v1/admin/projects/$PROJECT_SLUG/api-tokens" \
  -H "X-Bootstrap-Token: $BOOTSTRAP_TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"web-preview-publisher","purpose":"web-preview"}'
```

返回 `token` 仅用于安全凭据存储，不写入 Demo、仓库或分享 URL。

## 创建与更新

```bash
export APP_URL=https://verify.example.com
# WEB_PREVIEW_TOKEN 从调用方的凭据存储注入
curl --fail-with-body "$APP_URL/api/v1/web-previews" \
  -H "Authorization: Bearer $WEB_PREVIEW_TOKEN" \
  --form-string 'metadata={"title":"试听 Demo"}' \
  -F 'file=@demo.html;type=text/html'
```

ZIP 使用 `-F 'file=@dist.zip;type=application/zip'`。ZIP 根目录必须含 `index.html`，不要包裹 dist 目录。

```json
{"id":"<uuid>","version":1,"previewUrl":"https://verify.example.com/preview/<uuid>/"}
```

更新：相同 multipart 参数，`POST /api/v1/web-previews/<id>/versions`。
每次发布新版本，固定 `previewUrl` 不变；内容地址 `/preview/<id>/v/<version>/index.html` 不变。
并发更新返回 409，可稍后重试。发布无幂等键，超时后重试可能产生新版本/新记录。

撤销：`DELETE /api/v1/web-previews/<id>`，同一项目 Bearer Token，成功 204。
撤销后入口及所有历史资源返回 404，不可恢复或继续发布版本。已经下载到浏览器的内容无法收回。

## 交付格式与限制

- 单 HTML 或已构建静态 ZIP；单文件上传及 ZIP 解压后总量各 ≤ 20 MiB，ZIP ≤ 1000 条目。
- 标题必填，最长 200 字符；一个 multipart 文件；元数据 ≤ 4096 字节。
- 路径必须相对，无 `..`、绝对路径、反斜杠、符号链接、特殊文件；不支持包含 `% : ? #` 的文件名。
- 资源引用用相对路径，不使用 `/assets/...`；没有 SPA 路由兜底、服务端构建或后台运行环境。
- 链接持有者可访问，无过期和登录可见。不要上传密钥或敏感数据。
- sandbox 允许脚本，不授予同源权限。`localStorage`、Cookie 等访问必须 try/catch 并提供内存降级。
- 外部脚本：`https://cdnjs.cloudflare.com`；外部样式：该主机与 `https://fonts.googleapis.com`；字体：`https://fonts.gstatic.com`。
- ZIP 内脚本/样式/图片/字体/媒体可用；图片、媒体允许 data:/blob:，字体允许 data:。
- fetch、XHR、WebSocket、Worker、嵌套 frame、表单提交及其他外部加载被禁止；需要媒体时直接设置 audio/video 的 src，不使用 fetch 加载文件。
- data:/blob: 音频可播放；媒体支持 GET/HEAD、单段 Range、206 和 416。
- ES module 相对导入可使用内容端点提供的无凭据 CORS；依赖 fetch、存储或 eval 的框架构建不保证兼容。

常见错误：400 格式/ZIP 不合法，401/403 Token 无效或权限不足，404 不存在/跨项目/已撤销，409 并发更新，413 超限。

## 运维

MVP 使用 `VERIFY_HOME_STORAGE_DIR/web-previews` 持久化本地文件，元数据同目录原子替换。
此目录必须备份；此模块暂不使用 S3 driver。部署保持单实例或共享同一支持原子 mkdir/rename 的文件系统。
写入使用每预览 `.lock` 目录互斥；进程异常终止后，确认没有写入进程再清理残留 `.lock`、`.stage-*` 和未被 manifest 引用的新版本目录。
响应 `no-store`；边缘不得覆盖为缓存。运行回归：`pnpm test:e2e`。
