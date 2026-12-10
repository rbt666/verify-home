# 预览验收平台详细设计

> 这是最初的设计稿，部分选型没有采用：当前 API 使用 Node.js 原生 HTTP，没有引入 NestJS 和 Redis。实际行为以代码为准。

## 1. 背景

预览验收平台用于接收外部应用在实现某个产品需求时产生的操作记录、页面截图和运行元信息，并生成一个可访问的预览页，供开发、产品、测试快速查看功能实现效果。

平台的核心价值不是替代需求管理、自动化测试或缺陷系统，而是把“某次功能实现的现场证据”收集、组织和展示出来，降低跨团队验收成本。

## 2. 目标与边界

### 2.1 产品目标

- 外部应用可以通过 API 上传一次功能预览记录。
- 一次预览记录包含需求信息、版本信息、环境信息、设备信息、操作步骤和截图。
- 平台为每次上传生成唯一预览页。
- 开发者可以在预览页按步骤查看截图和上下文。
- 验收人员可以给预览记录设置简单状态：待查看、通过、不通过、需调整。

### 2.2 非目标

- 不做完整需求管理系统。
- 不做项目排期、任务分配、里程碑管理。
- 不做自动化测试执行平台。
- 不直接控制外部应用操作。
- 不自动判断功能是否合格。
- MVP 不做复杂截图 diff、视觉回归和 AI 分析。
- MVP 不做完整缺陷流转，只保留验收状态和备注。

## 3. 技术结论

推荐采用“前后端分离但同仓管理的模块化单体”：

- 前端：Next.js + React + TypeScript。
- 后端：NestJS + TypeScript。
- 数据库：PostgreSQL。
- ORM：Prisma。
- 对象存储：S3 兼容存储，例如 AWS S3、阿里云 OSS、MinIO。
- 缓存与队列：Redis + BullMQ，MVP 可选；如果先不做异步处理，可以延后接入。
- 鉴权：Web 用户使用会话登录，外部上传使用 API Token。
- 部署：Docker Compose 起步，后续可拆分为 Web、API、Worker 三个服务。

选择理由：

- 预览页属于典型 Web 产品，Next.js 适合快速构建开发者可用的页面。
- 上传 API 需要稳定的 OpenAPI 文档、鉴权、限流、multipart 处理和错误码，NestJS 更适合作为独立 API 层。
- PostgreSQL 能可靠表达项目、需求、预览记录、步骤、资产和权限关系。
- 截图文件不进入数据库，统一放对象存储，数据库只保存元信息和 storage key。
- 模块化单体可以降低 MVP 复杂度，同时保留后续拆分空间。

## 4. 总体架构

### 4.1 组件

```text
External App / Automation
        |
        | REST API + API Token
        v
API Service
        |
        | metadata
        v
PostgreSQL
        |
        | screenshot binary
        v
Object Storage

Web App
        |
        | session auth
        v
API Service / BFF
        |
        v
PostgreSQL + Object Storage

Worker, optional
        |
        | image metadata, thumbnails, cleanup
        v
PostgreSQL + Object Storage
```

### 4.2 模块划分

模块详细边界见 [module-boundaries.md](./module-boundaries.md)。所有后端业务模块必须满足“模块内单独可测试”：核心业务逻辑不依赖真实数据库、对象存储、HTTP 服务或其他业务模块的内部实现。

- `AuthModule`：用户登录、会话、API Token、权限校验。
- `ProjectModule`：项目、成员、项目级配置。
- `RequirementModule`：需求或功能点。
- `PreviewRunModule`：预览记录生命周期、查询、详情。
- `PreviewStepModule`：操作步骤、排序、截图关联。
- `AssetModule`：截图上传、对象存储、签名访问、元信息提取。
- `ReviewModule`：验收状态和备注。
- `ShareLinkModule`：临时公开链接。
- `AuditModule`：关键操作审计日志。

模块设计约束：

- 模块对外只暴露 application service、controller API、event 或 port。
- 模块不能直接访问其他模块的 repository 或 adapter。
- 数据库、对象存储、时间、随机数、权限判断等外部依赖必须通过接口注入。
- 单元测试和模块测试必须能在不启动完整系统的情况下运行。
- Adapter 集成测试可以访问 PostgreSQL、MinIO 或 Redis，但不能承载业务规则测试。

### 4.3 推荐仓库结构

```text
verify-home/
  apps/
    web/                 # Next.js 预览页和管理台
    api/                 # NestJS REST API
    worker/              # 可选异步任务
  packages/
    database/            # Prisma schema, migrations, seed
    shared/              # DTO, enums, validation schemas
    storage/             # S3/OSS/MinIO 适配
  docs/
    technical-design.md
    module-boundaries.md
    testing-strategy.md
```

## 5. 核心领域模型

### 5.1 实体关系

```text
User
  └─ ProjectMember
       └─ Project
            ├─ Requirement
            │    └─ PreviewRun
            │         ├─ PreviewStep
            │         │    └─ ScreenshotAsset
            │         └─ Review
            ├─ ApiToken
            └─ ShareLink
```

### 5.2 关键对象

#### Project

表示一个接入平台的产品或应用。

关键字段：

- `id`
- `slug`
- `name`
- `description`
- `createdAt`
- `updatedAt`

#### Requirement

表示一个可验收的需求或功能点。MVP 只保存最小信息，不做完整需求管理。

关键字段：

- `id`
- `projectId`
- `key`：需求编号，例如 `AUTH-001`
- `title`
- `description`
- `sourceUrl`：外部需求系统链接，可选
- `status`：`active`、`archived`
- `createdAt`
- `updatedAt`

#### PreviewRun

平台核心对象，表示一次完整上传的预览记录。

关键字段：

- `id`
- `projectId`
- `requirementId`
- `runNo`：同一需求下递增序号
- `title`
- `uploadStatus`：上传处理状态
- `reviewStatus`：验收状态
- `environment`：`dev`、`staging`、`prod_like` 等
- `sourceType`：`manual`、`playwright`、`cypress`、`app_sdk`、`other`
- `sourceName`
- `branch`
- `commitSha`
- `buildNumber`
- `appVersion`
- `deviceInfo`
- `summary`
- `reportMarkdown`：上传时附带的 markdown 实现报告，正文只对登录用户下发（见 §9.1）
- `coverAssetId`
- `stepCount`
- `createdByUserId`
- `createdByTokenId`
- `createdAt`
- `updatedAt`

上传处理状态建议：

- `created`
- `uploading`
- `processing`
- `ready`
- `failed`
- `expired`
- `deleted`

验收状态建议：

- `pending`
- `approved`
- `rejected`
- `needs_changes`

#### PreviewStep

表示一次操作步骤。

关键字段：

- `id`
- `runId`
- `stepIndex`
- `clientStepId`
- `title`
- `action`
- `description`
- `pageName`
- `pageUrl`
- `screenshotAssetId`
- `capturedAt`
- `durationMs`
- `metadata`
- `createdAt`

#### ScreenshotAsset

表示上传截图或衍生图片资源。

关键字段：

- `id`
- `projectId`
- `runId`
- `stepId`
- `storageBucket`
- `storageKey`
- `originalFilename`
- `contentType`
- `byteSize`
- `width`
- `height`
- `sha256`
- `status`
- `createdAt`

资产状态：

- `uploaded`
- `verified`
- `rejected`
- `deleted`

#### Review

表示对一次预览的验收动作。

关键字段：

- `id`
- `runId`
- `reviewerUserId`
- `status`
- `comment`
- `createdAt`

#### ApiToken

外部应用上传用，不保存明文 Token。

关键字段：

- `id`
- `projectId`
- `name`
- `tokenPrefix`
- `tokenHash`
- `scopes`
- `lastUsedAt`
- `expiresAt`
- `revokedAt`
- `createdAt`

建议 Token 格式：

```text
vh_live_<tokenIdPrefix>_<secret>
```

服务端用 `tokenIdPrefix` 快速定位记录，用 `tokenHash` 校验密钥。

## 6. 数据库设计

### 6.1 表清单

- `users`
- `projects`
- `project_members`
- `requirements`
- `preview_runs`
- `preview_steps`
- `screenshot_assets`
- `reviews`
- `api_tokens`
- `share_links`
- `audit_logs`
- `idempotency_keys`

### 6.2 关键索引

- `projects.slug` 唯一索引。
- `requirements(project_id, key)` 唯一索引。
- `preview_runs(project_id, requirement_id, created_at)` 普通索引。
- `preview_runs(project_id, review_status, created_at)` 普通索引。
- `preview_steps(run_id, step_index)` 唯一索引。
- `screenshot_assets(run_id)` 普通索引。
- `api_tokens(project_id, token_prefix)` 普通索引。
- `share_links(token_hash)` 唯一索引。
- `idempotency_keys(project_id, key)` 唯一索引。

### 6.3 JSON 字段约束

允许保留少量开放元信息：

- `PreviewRun.deviceInfo`
- `PreviewRun.extraMetadata`
- `PreviewStep.metadata`

但核心检索字段必须独立列化，例如环境、版本、commit、状态、创建时间，避免后期查询困难。

## 7. 上传 API 设计

### 7.1 鉴权

外部上传接口使用：

```http
Authorization: Bearer vh_live_xxx
```

API Token 必须绑定到项目，并具有 `preview:write` 权限。

### 7.2 MVP 上传模式

MVP 推荐支持一次性 multipart 上传：

```http
POST /api/v1/preview-runs
Content-Type: multipart/form-data
Authorization: Bearer vh_live_xxx
Idempotency-Key: optional-client-generated-key
```

表单字段：

- `metadata`：JSON 字符串。
- `files`：截图文件集合。

`metadata` 示例：

```json
{
  "projectKey": "verify-home",
  "requirementKey": "REQ-001",
  "requirementTitle": "用户登录流程",
  "title": "登录流程预览 - staging - build 1024",
  "environment": "staging",
  "sourceType": "playwright",
  "sourceName": "external-web-e2e",
  "branch": "feature/login",
  "commitSha": "a1b2c3d4",
  "buildNumber": "1024",
  "appVersion": "1.3.0",
  "deviceInfo": {
    "viewport": "1440x900",
    "browser": "Chrome 126",
    "os": "macOS",
    "deviceScaleFactor": 2
  },
  "reportMarkdown": "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |",
  "steps": [
    {
      "clientStepId": "step-1",
      "stepIndex": 1,
      "title": "打开登录页",
      "action": "navigate",
      "description": "进入 /login 页面",
      "pageName": "LoginPage",
      "pageUrl": "https://staging.example.com/login",
      "screenshotFile": "step-1.png",
      "capturedAt": "2026-07-07T01:00:00.000Z",
      "metadata": {
        "selector": null
      }
    }
  ]
}
```

响应：

```json
{
  "id": "run_01J...",
  "projectId": "proj_01J...",
  "requirementId": "req_01J...",
  "status": "ready",
  "previewUrl": "https://verify.example.com/projects/verify-home/requirements/REQ-001/runs/run_01J..."
}
```

### 7.3 上传校验规则

- `requirementKey` 必填。
- `title` 可选，不传则由需求标题、环境和时间生成。
- `steps` 至少 1 条，MVP 默认最多 100 条。
- 每个 step 必须有唯一 `stepIndex`。
- 每个 step 必须关联一个截图文件。
- 截图只允许 `image/png`、`image/jpeg`、`image/webp`。
- 单张图片默认最大 10 MB。
- 单次上传默认最大 500 MB。
- `commitSha` 如果存在，应限制长度并校验字符集。
- 所有字符串字段限制长度，防止异常大 payload。
- `reportMarkdown` 可选，最长 65 536 字符（UTF-16 码元），首尾空白会被 trim，trim 后为空即拒；
  它参与幂等 hash，所以同 key 改正文会得到 `409 IDEMPOTENCY_CONFLICT`。
- `metadata` 这个 multipart **字段本身**上限 4 MiB。此前只传了 `fileSize` 而没传 `fieldSize`，
  Busboy 默认 1 MiB 会把超限字段**静默截断**，截断后的 JSON 再死在 `parseUploadMetadata` 里，
  对外表现成 `400 VALIDATION_ERROR "metadata field must be valid upload metadata JSON"`，
  完全指不到真因；现在截断会被拒为 `413 PAYLOAD_TOO_LARGE`。
  注意 `deviceInfo` 与 `steps[].metadata` 本身既无大小也无深度限制，它们的天花板就是这个字段上限。

### 7.4 幂等设计

如果调用方传入 `Idempotency-Key`：

- 同一项目、同一 key 在有效期内只能生成一次结果。
- 第一次请求成功后，重复请求直接返回同一个 `PreviewRun`。
- 第一次请求失败且没有创建完整 run，可以允许重试。
- 幂等 key 建议保留 24 小时。

### 7.5 错误码

统一错误格式：

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid upload metadata",
    "details": [
      {
        "field": "steps[0].screenshotFile",
        "message": "File not found in multipart payload"
      }
    ],
    "requestId": "req_01J..."
  }
}
```

常见错误码：

- `UNAUTHORIZED`
- `FORBIDDEN`
- `TOKEN_EXPIRED`
- `VALIDATION_ERROR`
- `PAYLOAD_TOO_LARGE`
- `UNSUPPORTED_MEDIA_TYPE`
- `PROJECT_NOT_FOUND`
- `REQUIREMENT_NOT_FOUND`
- `IDEMPOTENCY_CONFLICT`
- `STORAGE_UPLOAD_FAILED`
- `INTERNAL_ERROR`

## 8. 后续上传扩展

当截图数量较多或文件较大时，建议扩展为三段式上传：

1. `POST /api/v1/preview-runs/init`
2. 客户端使用预签名 URL 直传对象存储。
3. `POST /api/v1/preview-runs/{id}/complete`

这种模式可以降低 API 服务的带宽压力，也更适合 CI 或自动化工具批量上传。MVP 可以先保留接口设计，不必立即实现。

## 9. 查询 API 设计

### 9.1 获取预览详情

```http
GET /api/v1/preview-runs/{runId}
```

返回：

```json
{
  "id": "run_01J...",
  "title": "登录流程预览 - staging - build 1024",
  "project": {
    "id": "proj_01J...",
    "slug": "verify-home",
    "name": "Verify Home"
  },
  "requirement": {
    "id": "req_01J...",
    "key": "REQ-001",
    "title": "用户登录流程",
    "sourceUrl": "https://example.com/requirements/REQ-001"
  },
  "environment": "staging",
  "reviewStatus": "pending",
  "commitSha": "a1b2c3d4",
  "buildNumber": "1024",
  "appVersion": "1.3.0",
  "deviceInfo": {},
  "report": {
    "status": "visible",
    "markdown": "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |"
  },
  "createdAt": "2026-07-07T01:00:00.000Z",
  "steps": [
    {
      "id": "step_01J...",
      "stepIndex": 1,
      "title": "打开登录页",
      "action": "navigate",
      "description": "进入 /login 页面",
      "pageUrl": "https://staging.example.com/login",
      "screenshot": {
        "id": "asset_01J...",
        "url": "https://signed-url",
        "width": 1440,
        "height": 900,
        "byteSize": 345678
      }
    }
  ]
}
```

`report` 是上传时那份 markdown 实现报告的**字段级门禁**，只有三种形态：

```jsonc
"report": { "status": "visible", "markdown": "..." }   // 会话用户（viewer 带 userId）
"report": { "status": "locked" }                        // 匿名只读 / 分享链接 / API token
// 这次上传没带 reportMarkdown 时，整个 report 键缺省（不是 null）
```

正文只可能出现在 `report.markdown` 这一处：`PreviewRunQueryService.getRunDetail` 返回的 `run`
上已经把 `reportMarkdown` 剥掉了，避免它顺着 `...(x !== undefined ? { x } : {})` 的展开风格
从第二个位置泄漏出去。判定由纯 domain policy `PreviewRunReportPolicy.accessFor(viewer)` 给出，
依据只有 `viewer.userId`——`resolveViewer` 把四种 viewer 编码成互斥的形状，只有会话用户带它。
API token 一律 locked：机器凭据不等于登录的人，第三方作为作者也不需要读回自己刚上传的正文。
列表接口（§9.2）永远不带 `report`。

### 9.2 列表查询

```http
GET /api/v1/projects/{projectSlug}/preview-runs?requirementKey=REQ-001&environment=staging&reviewStatus=pending&page=1&pageSize=20
```

支持过滤：

- `requirementKey`
- `environment`
- `reviewStatus`
- `sourceType`
- `branch`
- `commitSha`
- `createdFrom`
- `createdTo`

### 9.3 设置验收状态

```http
POST /api/v1/preview-runs/{runId}/review
Content-Type: application/json
```

请求：

```json
{
  "status": "needs_changes",
  "comment": "第三步按钮文案与需求不一致"
}
```

### 9.4 创建临时分享链接

```http
POST /api/v1/preview-runs/{runId}/share-links
Content-Type: application/json
```

请求：

```json
{
  "expiresInHours": 72
}
```

响应：

```json
{
  "url": "https://verify.example.com/share/sl_..."
}
```

## 10. 预览页设计

### 10.1 页面路由

登录访问：

```text
/projects/:projectSlug/requirements/:requirementKey/runs/:runId
```

临时公开访问：

```text
/share/:shareToken
```

### 10.2 页面结构

预览页建议采用三栏结构：

- 顶部信息栏：需求、环境、版本、上传时间、验收状态、分享按钮。
- 左侧步骤时间线：步骤序号、标题、操作类型、页面名称。
- 中央截图查看区：当前步骤截图、大图查看、缩放、适配宽度。
- 右侧详情区：操作描述、页面 URL、设备信息、构建信息、元数据。

在窄屏下变为：

- 顶部信息栏。
- 步骤下拉或横向步骤条。
- 截图查看区。
- 折叠详情面板。

### 10.3 交互能力

MVP 必做：

- 上一步 / 下一步。
- 点击步骤切换截图。
- 截图适配容器。
- 查看原图。
- 复制预览链接。
- 设置验收状态。
- 添加一条验收备注。

建议快捷键：

- `ArrowLeft`：上一步。
- `ArrowRight`：下一步。
- `F`：截图适配窗口。
- `O`：打开原图。

### 10.4 列表页

需求下的预览记录列表展示：

- 上传时间。
- 环境。
- 版本 / commit。
- 来源。
- 步骤数。
- 验收状态。
- 最新备注。

默认按 `createdAt desc` 排序。

## 11. 权限设计

### 11.1 用户角色

项目级角色：

- `owner`：项目所有配置、成员、Token 管理。
- `developer`：查看预览、创建分享链接、设置验收状态。
- `reviewer`：查看预览、设置验收状态。
- `viewer`：只读查看。

### 11.2 API Token 权限

Token scopes：

- `preview:write`：上传预览。
- `preview:read`：查询预览，MVP 可不开放。
- `project:read`：读取项目信息，MVP 可不开放。

MVP 只要求 `preview:write`。

### 11.3 分享链接

- 默认预览页需要登录。
- 分享链接默认只读。
- 分享链接必须有过期时间。
- 分享链接只授权访问单个 `PreviewRun`。
- 分享链接不允许设置验收状态。

## 12. 对象存储设计

### 12.1 Storage Key

建议路径：

```text
projects/{projectId}/runs/{runId}/steps/{stepIndex}/{assetId}.{ext}
```

缩略图后续可使用：

```text
projects/{projectId}/runs/{runId}/steps/{stepIndex}/{assetId}_thumb.webp
```

### 12.2 访问方式

- Bucket 私有。
- 预览页通过 API 获取短时有效签名 URL。
- 签名 URL 默认有效期 10 分钟。
- 页面可在过期后重新请求。

### 12.3 文件校验

上传时需要：

- 校验 content type。
- 校验文件 magic bytes。
- 计算 sha256。
- 读取图片宽高。
- 拒绝超过大小限制的图片。
- 如果对象存储写入成功但数据库事务失败，需要记录清理任务。

## 13. 事务与一致性

一次性上传推荐流程：

1. 鉴权 API Token。
2. 解析并校验 metadata。
3. 校验 multipart 文件集合。
4. 创建或获取幂等记录。
5. 创建 `PreviewRun`，状态为 `uploading`。
6. 上传截图到对象存储。
7. 创建 `ScreenshotAsset` 和 `PreviewStep`。
8. 设置 `PreviewRun.uploadStatus = ready`。
9. 返回预览 URL。

一致性策略：

- 数据库操作放在事务内，但对象存储不参与数据库事务。
- 如果对象存储成功、数据库失败，写入 `orphan_assets` 清理日志或后台定期清理。
- 如果数据库已创建但部分文件上传失败，run 标记为 `failed`，并保留失败原因。
- 重试请求通过 `Idempotency-Key` 复用结果。

## 14. 安全设计

### 14.1 API 安全

- 所有上传接口强制 HTTPS。
- API Token 只保存哈希。
- Token 支持过期和撤销。
- 上传接口做项目级限流。
- 请求体大小限制。
- 字段长度限制。
- 严格校验文件类型，不能依赖客户端传入的 content type。
- 返回错误不暴露内部存储路径。

### 14.2 Web 安全

- 登录态使用 HttpOnly、Secure、SameSite Cookie。
- 修改类接口启用 CSRF 保护。
- 页面展示用户上传文本时做转义。
- 外部 URL 只作为文本或安全链接展示，避免脚本注入。
- 分享链接使用高熵随机 token，数据库只保存哈希。
- markdown 实现报告（`apps/web/src/features/preview-run/components/markdown-report.tsx`）是全仓库
  唯一渲染第三方富文本的地方，安全边界如下：
  - **不引入 `rehype-raw`**。没有它，源码里的 `<script>`、`<img onerror>`、`<a href>` 只会停在
    惰性的 `raw` hast 节点上，再由 `rehype-sanitize` **整个丢弃**——不是转义成可见文本，是直接消失。
  - URL 走 react-markdown 内置的 `defaultUrlTransform`，配合 sanitize 的协议白名单，`javascript:`
    的 `href` / `src` 会被清成空属性（连属性都不留）。
  - sanitize 用**默认 schema，不再放宽**。表格列对齐在 hast 上是 `align` 属性，默认白名单本来就放行；
    DOM 上看到的 `style="text-align:left"` 是 `hast-util-to-jsx-runtime` 在 sanitize **之后**只为
    `th`/`td` 合成的。所以额外放行 `style` 对对齐毫无帮助，只会白白扩大白名单。
  - 报告里的外链和图片指向任意第三方主机，因此 `a` 加 `target="_blank" rel="noreferrer noopener"`、
    `img` 加 `referrerPolicy="no-referrer" loading="lazy"`，避免把登录用户的 Referer / IP 泄过去。
  - 全仓库仍然零 `dangerouslySetInnerHTML`：react-markdown 走 `hast-util-to-jsx-runtime` 产出 React
    元素，这条底线是**结构性**保住的，不靠自觉。
- 报告正文只下发给登录用户（见 §9.1 的 `report` 字段级门禁）；匿名只读、分享链接、API token 拿到
  `{ "status": "locked" }`，正文一个字节都不发。

### 14.3 权限校验

所有查询都必须检查：

- 用户是否属于项目。
- 用户角色是否允许对应操作。
- 分享 token 是否未过期且只访问对应 run。

## 15. 性能与容量

### 15.1 MVP 默认限制

- 单次预览最多 100 步。
- 单张截图最大 10 MB。
- 单次上传最大 500 MB。
- `reportMarkdown` 最长 65 536 字符；`metadata` 这个 multipart 字段最大 4 MiB。
- 项目列表默认分页 20 条。
- 签名 URL 有效期 10 分钟。

### 15.2 性能策略

- 列表页不加载全部 step 和截图 URL。
- 详情页一次返回 step 元信息，截图 URL 可按需刷新。
- 图片展示使用浏览器原生懒加载。
- 后续通过 Worker 生成缩略图，列表页只加载缩略图。
- 大图查看避免把多张原图同时放入 DOM。

## 16. 可观测性

### 16.1 日志

每个请求生成 `requestId`，日志包含：

- `requestId`
- `projectId`
- `runId`
- `tokenId`
- `userId`
- `durationMs`
- `statusCode`
- `errorCode`

### 16.2 指标

建议记录：

- 上传成功数。
- 上传失败数。
- 平均上传耗时。
- 对象存储失败数。
- 单次上传大小分布。
- 预览页访问数。
- 验收状态变更数。

### 16.3 审计

写入审计日志的动作：

- 创建 API Token。
- 撤销 API Token。
- 上传 PreviewRun。
- 删除 PreviewRun。
- 修改验收状态。
- 创建分享链接。

## 17. 部署设计

### 17.1 本地开发

使用 Docker Compose 启动依赖：

- PostgreSQL
- MinIO
- Redis，可选

应用本地启动：

```text
apps/api     -> http://localhost:3001
apps/web     -> http://localhost:3000
MinIO        -> http://localhost:9000
PostgreSQL   -> localhost:5432
```

### 17.2 生产部署

基础形态：

- `web`：Next.js 服务。
- `api`：NestJS 服务。
- `worker`：异步任务服务，可选。
- `postgres`：托管 PostgreSQL。
- `object-storage`：托管 S3/OSS。
- `redis`：托管 Redis，可选。

### 17.3 环境变量

关键环境变量：

```text
DATABASE_URL
REDIS_URL
S3_ENDPOINT
S3_REGION
S3_BUCKET
S3_ACCESS_KEY_ID
S3_SECRET_ACCESS_KEY
PUBLIC_WEB_BASE_URL
API_BASE_URL
SESSION_SECRET
API_TOKEN_PEPPER
MAX_UPLOAD_BYTES
MAX_SCREENSHOT_BYTES
```

## 18. 测试策略

详细测试方案见 [testing-strategy.md](./testing-strategy.md)。本节只保留总体要求。

### 18.1 单元测试

- metadata validation。
- API Token 校验。
- 权限策略。
- storage key 生成。
- review status 状态流转。
- 每个模块的 domain 和 application 逻辑必须可以脱离数据库单独测试。

### 18.2 集成测试

- multipart 上传成功。
- 缺失截图上传失败。
- 文件类型非法上传失败。
- 幂等重复上传返回同一 run。
- 无权限访问项目失败。
- 分享链接过期后不可访问。
- Prisma repository、对象存储 adapter、multipart parser 等基础设施适配器需要独立集成测试。

### 18.3 E2E 测试

- 创建项目。
- 创建 API Token。
- 通过上传 API 上传预览。
- 打开预览页。
- 切换步骤。
- 设置验收状态。
- 创建分享链接并打开。

### 18.4 契约测试

为外部应用提供 OpenAPI schema，并在 CI 中校验：

- 请求 DTO。
- 响应 DTO。
- 错误格式。

### 18.5 模块测试

模块测试用于验证单个业务模块的 application service。模块测试必须使用 fake ports 替换数据库、对象存储、权限服务、时间和随机数，确保模块可以独立运行。

每个模块至少覆盖：

- public service 的成功路径。
- public service 的失败路径。
- 权限拒绝。
- 参数校验错误。
- 关键状态流转。
- 跨模块依赖失败时的处理。

## 19. MVP 里程碑

### Milestone 1：基础骨架

- 初始化 monorepo。
- 搭建 Web、API、数据库、对象存储。
- 用户登录。
- 项目和需求基础模型。

### Milestone 2：上传闭环

- API Token 管理。
- 一次性 multipart 上传。
- 图片写入对象存储。
- `PreviewRun`、`PreviewStep`、`ScreenshotAsset` 入库。
- 返回预览 URL。

### Milestone 3：预览页

- 预览详情页。
- 步骤时间线。
- 截图查看。
- 元信息展示。
- 列表页。

### Milestone 4：验收与分享

- 验收状态。
- 验收备注。
- 临时分享链接。
- 审计日志。

### Milestone 5：稳定性补齐

- 幂等上传。
- 上传限流。
- OpenAPI 文档。
- 集成测试。
- 部署脚本。

## 20. 风险与应对

### 20.1 大文件上传压垮 API 服务

风险：一次性 multipart 上传会让 API 服务承担带宽和内存压力。

应对：MVP 控制文件大小和步骤数；后续增加预签名直传。

### 20.2 截图和步骤错配

风险：metadata 中的步骤和 multipart 文件名不一致。

应对：强制 `screenshotFile` 必须匹配文件名，上传前完整校验。

### 20.3 权限泄漏

风险：预览中可能包含未发布功能或敏感数据。

应对：Bucket 私有、默认登录访问、分享链接过期、严格项目权限。

### 20.4 对象存储和数据库不一致

风险：文件上传成功但数据库写入失败，产生孤儿文件。

应对：记录清理任务，后台定期扫描 run 目录和资产表差异。

### 20.5 平台逐渐变成需求管理系统

风险：功能范围膨胀。

应对：坚持只保存验收预览所需最小需求信息，外部需求系统通过 `sourceUrl` 关联。

## 21. 验收标准

MVP 技术验收标准：

- 可以创建项目和需求。
- 可以创建项目级 API Token。
- 外部应用可以通过 API 上传包含多步骤截图的预览记录。
- 上传成功后返回唯一预览 URL。
- 预览页可以展示需求、环境、版本、设备、步骤和截图。
- 用户可以切换步骤并查看原图。
- 用户可以设置验收状态和备注。
- 未登录用户不能访问私有预览页。
- 分享链接可以在有效期内只读访问指定预览。
- 上传错误返回结构化错误码和 requestId。
- 基础集成测试覆盖上传、查看、验收、分享和权限。

## 22. 首版实现建议

首版不要过早实现复杂的自动化测试执行、截图 diff 和评论线程。优先把上传协议、预览页和权限闭环做稳定。

最小可上线版本应包含：

- 项目。
- 需求。
- API Token。
- 预览上传。
- 预览详情页。
- 验收状态。
- 私有访问。

做到这一步后，平台已经能支撑“外部应用完成功能后，把实现现场上传给开发者快速验收”的核心场景。
