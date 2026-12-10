# 模块划分与独立可测试设计

## 1. 设计目标

本文定义预览验收平台的模块边界、依赖方向、公开接口和测试边界。核心要求是：每个模块可以在不启动完整系统的情况下单独测试。

模块独立可测试的含义：

- 模块的核心业务逻辑可以用单元测试直接覆盖，不依赖真实数据库、对象存储、HTTP 服务或浏览器。
- 模块的持久化、外部服务调用通过端口接口隔离，测试时可以替换为 fake、mock 或 test adapter。
- 模块对外只暴露明确的 application service、controller API、event 或 port，不允许跨模块直接访问内部 repository 或私有函数。
- 每个模块都有自己的 fixture、builder 和测试用例，不依赖其他模块的测试数据初始化。

## 2. 分层原则

### 2.1 模块内部结构

每个后端业务模块建议使用同一种结构：

```text
modules/{module-name}/
  domain/
    entities.ts
    value-objects.ts
    policies.ts
    errors.ts
  application/
    commands/
    queries/
    services/
    dto/
  ports/
    repositories.ts
    external-services.ts
  adapters/
    prisma/
    http/
    storage/
  presentation/
    controllers.ts
  tests/
    builders.ts
    fakes.ts
    unit/
    module/
```

说明：

- `domain`：纯业务规则，不导入 NestJS、Prisma、S3 SDK、Redis SDK。
- `application`：编排用例，例如创建预览、设置验收状态。
- `ports`：模块依赖外部能力的接口定义。
- `adapters`：端口的具体实现，例如 Prisma repository、S3 storage adapter。
- `presentation`：HTTP controller、request validation、response mapping。
- `tests`：模块自己的测试工具和用例。

### 2.2 依赖方向

允许的依赖方向：

```text
presentation -> application -> domain
application -> ports
adapters -> ports
adapters -> external libraries
```

禁止的依赖：

- `domain` 依赖 `application`、`adapters`、NestJS、Prisma。
- 一个模块直接导入另一个模块的 `adapters` 或 repository。
- Controller 直接访问 Prisma。
- Web 前端直接访问数据库。
- 上传 API 直接拼接对象存储 URL 给前端，必须通过 Asset 模块签名。

### 2.3 跨模块通信

跨模块只允许三种方式：

- 调用对方公开的 application service。
- 依赖对方声明的 port，并在组合层注入实现。
- 发布领域事件或应用事件。

示例：

- `PreviewRunModule` 需要写入截图时，依赖 `AssetWritePort`，不直接调用 S3 SDK。
- `ReviewModule` 需要检查用户是否能审核时，依赖 `ProjectPermissionPort`，不直接查 `project_members`。
- `ShareLinkModule` 需要生成预览分享页时，只记录 `runId`，不复制 `PreviewRun` 数据。

## 3. 后端模块

### 3.1 AuthModule

职责：

- 用户登录态。
- API Token 创建、哈希校验、撤销、过期判断。
- 当前用户和当前 API 调用方解析。

拥有的数据：

- `users`
- `api_tokens`
- 可选 `sessions`

对外接口：

- `AuthService.verifyApiToken(token): AuthenticatedApiToken`
- `AuthService.getCurrentUser(session): CurrentUser`
- `ApiTokenService.createToken(projectId, input): CreatedApiToken`
- `ApiTokenService.revokeToken(tokenId)`

出站依赖：

- `UserRepository`
- `ApiTokenRepository`
- `PasswordHasher`
- `TokenHasher`
- `Clock`

独立测试要求：

- 单元测试覆盖 Token 格式、哈希校验、过期、撤销、scope 检查。
- 模块测试使用 fake repository，不需要真实数据库。
- 集成测试再验证 Prisma repository 和数据库唯一索引。

禁止：

- AuthModule 不负责项目成员业务规则，只提供身份和 token scope。

### 3.2 ProjectModule

职责：

- 项目创建、查询。
- 项目成员和角色。
- 项目级权限判断。

拥有的数据：

- `projects`
- `project_members`

对外接口：

- `ProjectService.getProjectBySlug(slug)`
- `ProjectPermissionService.assertCanViewProject(userId, projectId)`
- `ProjectPermissionService.assertCanReview(userId, projectId)`
- `ProjectPermissionService.assertCanManageToken(userId, projectId)`
- `ProjectPermissionPort`，供其他模块依赖。

出站依赖：

- `ProjectRepository`
- `ProjectMemberRepository`

独立测试要求：

- 单元测试覆盖角色权限矩阵。
- 模块测试用内存 project/member repository。
- 集成测试覆盖 `projects.slug` 唯一约束和成员查询。

禁止：

- ProjectModule 不读取预览、需求、截图和验收详情。

### 3.3 RequirementModule

职责：

- 保存预览所需的最小需求信息。
- 根据 `requirementKey` 查找或创建需求。
- 关联外部需求系统 URL。

拥有的数据：

- `requirements`

对外接口：

- `RequirementService.getRequirement(projectId, key)`
- `RequirementService.upsertRequirement(projectId, input)`
- `RequirementReadPort`

出站依赖：

- `RequirementRepository`
- `ProjectPermissionPort`，仅在需要用户上下文的查询中使用。

独立测试要求：

- 单元测试覆盖 key 校验、标题默认值、归档需求行为。
- 模块测试使用 fake requirement repository。
- 集成测试覆盖 `(project_id, key)` 唯一约束。

禁止：

- RequirementModule 不管理完整需求生命周期。
- RequirementModule 不写入 PreviewRun。

### 3.4 PreviewRunModule

职责：

- 创建一次预览记录。
- 管理上传状态。
- 查询预览详情和列表。
- 生成预览 URL。
- 维护 run 与步骤、截图的逻辑关系。

拥有的数据：

- `preview_runs`
- `idempotency_keys`

协作数据：

- 通过 `PreviewStepModule` 创建步骤。
- 通过 `AssetModule` 写入截图。
- 通过 `RequirementModule` 获取需求。

对外接口：

- `PreviewRunUploadService.createRunFromMultipart(input)`
- `PreviewRunQueryService.getRunDetail(runId, viewer)`
- `PreviewRunQueryService.listRuns(filter, viewer)`
- `PreviewRunStateService.markReady(runId)`
- `PreviewRunStateService.markFailed(runId, reason)`

出站依赖：

- `PreviewRunRepository`
- `IdempotencyRepository`
- `RequirementReadPort`
- `RequirementWritePort`
- `AssetWritePort`
- `PreviewStepWritePort`
- `ProjectPermissionPort`
- `Clock`
- `TransactionPort`

独立测试要求：

- 单元测试覆盖上传编排、状态流转、幂等分支、错误回滚策略。
- 模块测试使用 fake requirement、fake asset、fake step repository。
- 不启动对象存储也能测试完整创建 run 的业务流程。
- 集成测试再使用 PostgreSQL + MinIO 覆盖真实 multipart 上传。

禁止：

- 不直接使用 S3 SDK。
- 不直接写 `preview_steps` 表，必须通过 `PreviewStepWritePort`。
- 不直接生成图片签名 URL，必须通过 `AssetReadPort`。

### 3.5 PreviewStepModule

职责：

- 创建和查询步骤。
- 校验步骤排序、唯一性和截图引用。
- 为预览页返回步骤时间线。

拥有的数据：

- `preview_steps`

对外接口：

- `PreviewStepWritePort.createSteps(runId, steps)`
- `PreviewStepReadService.listSteps(runId)`
- `PreviewStepPolicy.validateStepSequence(steps)`

出站依赖：

- `PreviewStepRepository`

独立测试要求：

- 单元测试覆盖 stepIndex 连续性、重复 stepIndex、截图缺失、排序。
- 模块测试使用 fake repository。
- 集成测试覆盖 `(run_id, step_index)` 唯一约束。

禁止：

- PreviewStepModule 不上传或解析图片文件。
- PreviewStepModule 不判断用户权限，权限由调用方或查询层前置校验。

### 3.6 AssetModule

职责：

- 接收截图文件。
- 校验文件类型、大小、magic bytes。
- 计算 sha256、读取宽高。
- 写入对象存储。
- 创建资产元信息。
- 生成短期签名 URL。

拥有的数据：

- `screenshot_assets`
- 可选 `orphan_assets`

对外接口：

- `AssetWritePort.storeScreenshot(input): ScreenshotAsset`
- `AssetReadPort.getSignedUrl(assetId, viewer): SignedAssetUrl`
- `AssetReadPort.getAssetsByRun(runId)`
- `AssetCleanupService.cleanupOrphans()`

出站依赖：

- `AssetRepository`
- `ObjectStoragePort`
- `ImageInspector`
- `HashService`
- `Clock`

独立测试要求：

- 单元测试覆盖 storage key 生成、content type 校验、magic bytes 校验、大小限制。
- 模块测试使用 fake object storage 和 fake image inspector。
- 集成测试使用 MinIO 或 S3 兼容测试容器验证真实上传和签名 URL。

禁止：

- AssetModule 不创建 PreviewRun。
- AssetModule 不知道需求或验收业务。

### 3.7 ReviewModule

职责：

- 设置预览验收状态。
- 保存验收备注。
- 记录验收历史。

拥有的数据：

- `reviews`
- `preview_runs.review_status` 的更新入口由 ReviewModule 控制。

对外接口：

- `ReviewService.setReviewStatus(runId, reviewer, input)`
- `ReviewService.getLatestReview(runId)`

出站依赖：

- `ReviewRepository`
- `PreviewRunReviewPort`
- `ProjectPermissionPort`
- `AuditWritePort`
- `Clock`

独立测试要求：

- 单元测试覆盖状态枚举、备注长度、角色权限、重复审核。
- 模块测试使用 fake preview run port 和 fake permission port。
- 集成测试覆盖 review 写入与 `preview_runs.review_status` 同步。

禁止：

- ReviewModule 不读取截图。
- ReviewModule 不创建分享链接。

### 3.8 ShareLinkModule

职责：

- 为单个预览记录创建临时只读分享链接。
- 校验分享 token。
- 限制过期时间。

拥有的数据：

- `share_links`

对外接口：

- `ShareLinkService.createShareLink(runId, user, expiresInHours)`
- `ShareLinkService.resolveShareToken(token): SharedPreviewGrant`

出站依赖：

- `ShareLinkRepository`
- `PreviewRunReadPort`
- `ProjectPermissionPort`
- `TokenHasher`
- `RandomTokenGenerator`
- `Clock`

独立测试要求：

- 单元测试覆盖 token 哈希、过期、只读授权、最大有效期。
- 模块测试使用 fake repositories。
- 集成测试覆盖数据库唯一索引和过期查询。

禁止：

- 分享 token 明文不能入库。
- 分享链接不允许写验收状态。

### 3.9 AuditModule

职责：

- 记录安全和业务关键动作。
- 支持按项目和 run 查询审计日志。

拥有的数据：

- `audit_logs`

对外接口：

- `AuditWritePort.write(event)`
- `AuditQueryService.listByProject(projectId, filter)`

出站依赖：

- `AuditRepository`
- `Clock`

独立测试要求：

- 单元测试覆盖事件字段规范、敏感字段过滤。
- 模块测试使用 fake repository。
- 集成测试覆盖批量写入和查询索引。

禁止：

- AuditModule 不影响主流程成功失败。审计写入失败应被监控，但不能默认阻断上传。

## 4. 前端模块

### 4.1 Web App 分区

建议前端按 feature 划分：

```text
apps/web/src/
  app/
    projects/
    share/
  features/
    auth/
    project/
    requirement/
    preview-run/
    review/
    share-link/
  components/
    layout/
    feedback/
    data-display/
  lib/
    api-client/
    permissions/
    date/
```

### 4.2 PreviewRun 前端模块

职责：

- 预览详情页。
- 步骤时间线。
- 截图查看器。
- 元信息面板。
- 列表页。

对外接口：

- `PreviewRunPage`
- `PreviewTimeline`
- `ScreenshotViewer`
- `PreviewMetadataPanel`
- `usePreviewRun(runId)`

独立测试要求：

- 组件测试使用 mock API response，不依赖真实 API。
- 截图查看器测试覆盖缩放、适配、切换步骤、空状态。
- 页面测试覆盖加载、错误、无权限和分享访问状态。

禁止：

- 组件不直接拼接后端 URL，统一通过 API client。
- 组件不直接处理权限算法，只消费权限结果。

### 4.3 Review 前端模块

职责：

- 展示当前验收状态。
- 提交验收状态和备注。

独立测试要求：

- 表单组件测试覆盖状态切换、备注长度、提交失败。
- hook 测试使用 mock mutation。
- E2E 测试覆盖真实提交后页面状态刷新。

### 4.4 Share 前端模块

职责：

- 打开公开分享页。
- 只读展示指定预览。
- 处理链接过期和无效状态。

独立测试要求：

- 组件测试覆盖正常、过期、无效 token。
- E2E 测试覆盖有效分享链接打开预览页。

## 5. 共享包

### 5.1 packages/shared

职责：

- 枚举。
- DTO 类型。
- Zod 或同类 validation schema。
- 错误码定义。

独立测试要求：

- schema 测试覆盖合法和非法请求。
- 类型只作为编译期约束，运行时仍以 schema 校验为准。

禁止：

- 不放业务服务。
- 不依赖数据库、HTTP、NestJS、React。

### 5.2 packages/database

职责：

- Prisma schema。
- migration。
- seed。
- 数据库测试工具。

独立测试要求：

- migration 测试。
- repository integration 测试。
- seed 幂等测试。

禁止：

- 不放业务规则。

### 5.3 packages/storage

职责：

- 对象存储端口和 S3/OSS/MinIO adapter。
- 签名 URL 生成。
- storage key 工具。

独立测试要求：

- storage key 单元测试。
- fake adapter 单元测试。
- MinIO 集成测试。

禁止：

- 不知道 PreviewRun、Requirement、Review 的业务细节。

## 6. 模块组合层

组合层负责把各模块和 adapter 接起来。建议在 `apps/api/src/app.module.ts` 或专门的 `composition/` 中完成依赖注入。

组合层可以知道所有模块；业务模块不能反向知道组合层。

示例：

```text
PreviewRunModule
  needs AssetWritePort
  gets AssetService from AssetModule

ReviewModule
  needs ProjectPermissionPort
  gets ProjectPermissionService from ProjectModule
```

## 7. 模块独立测试标准

一个模块只有满足以下条件，才认为“模块内单独可测试”：

- 可以只运行该模块的单元测试，不启动数据库。
- 可以只运行该模块的 module test，使用 fake ports 覆盖主要用例。
- 模块测试不需要先创建真实用户、项目、需求等跨模块 fixture；需要的上下文用 builder 构造。
- 模块对外依赖都有接口定义，并在测试中可替换。
- 模块所有 public service 的成功路径和失败路径都有测试。
- 模块的 public API 有契约测试或 DTO schema 测试。
- 关键状态流转有表驱动测试。

## 8. 代码评审检查项

新增或修改模块时检查：

- 是否新增了跨模块直接 repository 调用。
- 是否把业务规则写进 controller 或 adapter。
- 是否有无法替换的真实外部依赖。
- 是否新增了共享包对业务模块的反向依赖。
- 是否有对应的 unit、module 或 integration 测试。
- 是否更新了 OpenAPI 或 DTO schema。
- 是否为错误分支补充了结构化错误码。

## 9. 首版模块交付顺序

建议按以下顺序实现，降低循环依赖风险：

1. `packages/shared`
2. `packages/database`
3. `packages/storage`
4. `AuthModule`
5. `ProjectModule`
6. `RequirementModule`
7. `AssetModule`
8. `PreviewStepModule`
9. `PreviewRunModule`
10. `ReviewModule`
11. `ShareLinkModule`
12. `AuditModule`
13. `apps/web` 预览和管理页面

其中 `PreviewRunModule` 是编排模块，必须等 `RequirementModule`、`AssetModule` 和 `PreviewStepModule` 的端口稳定后再实现。
