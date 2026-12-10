# 测试策略与模块测试设计

## 1. 测试目标

预览验收平台的测试目标是保证三个核心闭环可靠：

- 上传闭环：外部应用上传 metadata 和截图后，平台能生成正确的预览记录。
- 预览闭环：开发者打开预览页后，能稳定查看步骤、截图和元信息。
- 验收闭环：验收人员能设置状态、备注和分享链接，权限边界清晰。

同时要求所有业务模块可以单独测试。任何模块都不能因为依赖真实数据库、对象存储、登录态或其他业务模块而无法运行自己的测试。

## 2. 测试分层

### 2.1 Static Checks

目的：

- 在运行测试前发现类型、格式、lint 和依赖边界问题。

覆盖：

- TypeScript 类型检查。
- ESLint。
- Prettier 或 Biome 格式检查。
- 依赖方向检查。
- OpenAPI schema 生成检查。

建议命令：

```text
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test:boundaries
```

### 2.2 Unit Tests

目的：

- 验证纯业务规则和工具函数。
- 不访问数据库、网络、对象存储、文件系统。

适用对象：

- domain policies。
- validation schema。
- storage key 生成。
- Token 哈希和过期判断。
- 权限矩阵。
- 状态流转。

要求：

- 快速，单机可频繁运行。
- 失败时定位到具体函数或 policy。
- 使用 builder 构造输入，避免大量重复 fixture。

建议命令：

```text
pnpm test:unit
```

### 2.3 Module Tests

目的：

- 验证一个业务模块的 application service 能独立完成用例。
- 使用 fake ports 替换其他模块、数据库和外部系统。

特点：

- 不启动完整 NestJS 应用。
- 可以只创建该模块的 testing module。
- 依赖通过 interface 注入 fake implementation。
- 重点覆盖成功路径、失败路径、权限拒绝、状态冲突。

建议命令：

```text
pnpm test:module
```

### 2.4 Integration Tests

目的：

- 验证真实 adapter 与基础设施的行为。

覆盖：

- Prisma repository + PostgreSQL。
- S3/MinIO storage adapter。
- multipart parser。
- API Token repository。
- signed URL 生成。
- 数据库唯一索引和事务。

要求：

- 可以使用 Docker Compose 或 Testcontainers 启动 PostgreSQL、MinIO、Redis。
- 每个测试文件独立清理数据。
- 不依赖测试执行顺序。

建议命令：

```text
pnpm test:integration
```

### 2.5 API Contract Tests

目的：

- 保证外部应用接入的上传 API 稳定。

覆盖：

- OpenAPI schema 是否与 DTO 一致。
- 合法 request 是否通过。
- 非法 request 是否返回结构化错误。
- response 字段是否兼容。
- 错误码是否稳定。

要求：

- 外部 API 的破坏性变更必须显式评审。
- 错误格式固定为 `{ error: { code, message, details, requestId } }`。

建议命令：

```text
pnpm test:contract
```

### 2.6 E2E Tests

目的：

- 验证用户真实路径。

覆盖：

- 创建项目。
- 创建 API Token。
- 上传预览。
- 打开预览页。
- 切换步骤。
- 设置验收状态。
- 创建分享链接。
- 通过分享链接只读访问。

工具：

- API E2E：Supertest。
- Web E2E：Playwright。

建议命令：

```text
pnpm test:e2e
```

### 2.7 Visual Smoke Tests

目的：

- 确认预览页关键 UI 没有空白、错位、遮挡和不可操作。

覆盖：

- 桌面视口预览详情页。
- 移动视口预览详情页。
- 分享页。
- 截图查看器。

说明：

- MVP 不做严格视觉回归。
- 只做关键页面截图和基础断言。

建议命令：

```text
pnpm test:visual-smoke
```

## 3. 模块测试矩阵

| 模块 | Unit | Module | Integration | Contract | E2E |
| --- | --- | --- | --- | --- | --- |
| AuthModule | Token、scope、过期 | 登录态和 API Token fake repo | Token repository | Auth error response | 创建 Token |
| ProjectModule | 权限矩阵 | 项目成员权限 | 项目唯一索引 | 项目查询 DTO | 项目访问控制 |
| RequirementModule | key 校验 | upsert 需求 | 需求唯一索引 | 需求 DTO | 上传时自动关联 |
| AssetModule | 文件校验、key 生成 | fake storage 上传 | MinIO 上传签名 | asset response | 预览页加载图片 |
| PreviewStepModule | step 排序 | fake repo 创建步骤 | step 唯一索引 | step DTO | 步骤切换 |
| PreviewRunModule | 状态、幂等 | fake ports 创建 run | 事务、multipart | 上传 API | 上传后打开预览 |
| ReviewModule | 状态流转 | fake permission 审核 | review 同步 run | review API | 提交验收 |
| ShareLinkModule | token、过期 | fake run 查询 | share token 索引 | share API | 打开分享页 |
| AuditModule | 事件规范 | fake repo 写入 | 审计日志索引 | 可选 | 可选 |
| Web Preview | 组件状态 | mock API 页面 | 可选 | API client | Playwright |

## 4. 模块独立测试模式

### 4.1 后端单元测试

示例结构：

```text
apps/api/src/modules/preview-run/tests/unit/
  preview-run-state.policy.spec.ts
  upload-metadata.schema.spec.ts
  idempotency.policy.spec.ts
```

要求：

- 只导入 `domain` 和 `application` 中的纯函数或 class。
- 不创建 Nest testing module。
- 不连接数据库。

### 4.2 后端模块测试

示例结构：

```text
apps/api/src/modules/preview-run/tests/module/
  create-run-from-multipart.spec.ts
  get-run-detail.spec.ts
```

测试依赖：

```text
FakePreviewRunRepository
FakeIdempotencyRepository
FakeRequirementPort
FakeAssetWritePort
FakePreviewStepWritePort
FakeProjectPermissionPort
FixedClock
```

测试重点：

- 正常上传创建 run。
- metadata 校验失败。
- 截图缺失失败。
- 幂等 key 命中返回已有 run。
- Asset 写入失败后 run 标记为 failed。
- 无权限访问 run 失败。

### 4.3 Adapter 集成测试

示例结构：

```text
apps/api/src/modules/asset/tests/integration/
  s3-object-storage.adapter.spec.ts
  prisma-asset.repository.spec.ts
```

要求：

- adapter 集成测试可以访问真实基础设施。
- 只验证 adapter 行为，不重复业务规则测试。
- 每个 adapter 的测试要能独立运行。

### 4.4 前端组件测试

示例结构：

```text
apps/web/src/features/preview-run/tests/
  ScreenshotViewer.test.tsx
  PreviewTimeline.test.tsx
  PreviewMetadataPanel.test.tsx
```

要求：

- 使用 mock API response。
- 不依赖真实后端。
- 覆盖 loading、empty、error、ready 四类状态。

## 5. 关键业务测试用例

### 5.1 上传成功

前置：

- 项目存在。
- API Token 有 `preview:write` scope。
- metadata 合法。
- 每个步骤都有对应截图。

断言：

- 返回 `status = ready`。
- 返回 `previewUrl`。
- 创建 `PreviewRun`。
- 创建全部 `PreviewStep`。
- 创建全部 `ScreenshotAsset`。
- `stepCount` 正确。
- `coverAssetId` 指向第一张截图。

### 5.2 上传 metadata 非法

覆盖：

- `requirementKey` 缺失。
- `steps` 为空。
- `stepIndex` 重复。
- `screenshotFile` 不存在。
- `environment` 非法。
- 字段长度超限。

断言：

- 返回 `VALIDATION_ERROR`。
- 不创建 `PreviewRun`。
- 不写对象存储。

### 5.3 文件非法

覆盖：

- 文件超过大小限制。
- content type 不支持。
- magic bytes 与 content type 不一致。
- 图片无法解析宽高。

断言：

- 返回 `UNSUPPORTED_MEDIA_TYPE` 或 `PAYLOAD_TOO_LARGE`。
- 不创建 ready 状态 run。
- 已上传的临时对象被清理或进入 orphan 清理队列。

### 5.4 幂等上传

前置：

- 同一项目使用相同 `Idempotency-Key`。

断言：

- 第一次成功创建 run。
- 第二次返回同一 run。
- 如果第二次请求 payload hash 不同，返回 `IDEMPOTENCY_CONFLICT`。

### 5.5 预览详情权限

覆盖：

- 项目成员可访问。
- 非项目成员不可访问。
- 有效分享链接可只读访问。
- 过期分享链接不可访问。

断言：

- 私有访问失败返回 `FORBIDDEN`。
- 过期分享失败返回 `SHARE_LINK_EXPIRED`。
- 分享访问不返回敏感内部字段。

### 5.6 验收状态

覆盖：

- reviewer 设置 `approved`。
- developer 设置 `needs_changes`。
- viewer 设置状态失败。
- 备注超长失败。

断言：

- `reviews` 新增记录。
- `preview_runs.review_status` 同步更新。
- 写入审计日志。

### 5.7 签名 URL 刷新

覆盖：

- 首次打开详情页返回签名 URL。
- URL 过期后重新获取。
- 无权限用户不能获取签名 URL。

断言：

- URL 有有效期。
- 不暴露真实 bucket 私有路径。

## 6. 测试数据策略

### 6.1 Builder

每个模块维护自己的 builder：

```text
buildProject()
buildRequirement()
buildPreviewRun()
buildPreviewStep()
buildScreenshotAsset()
buildApiToken()
buildUser()
```

要求：

- builder 默认生成合法对象。
- 测试只覆盖差异字段。
- builder 不写数据库。

### 6.2 Fixture 文件

建议保留少量固定图片：

```text
test/fixtures/images/
  valid-1440x900.png
  valid-mobile.webp
  invalid-image.txt
  wrong-magic.png
```

要求：

- 图片体积小。
- 只用于文件校验和上传集成测试。
- 不把真实业务截图放进仓库。

### 6.3 数据库清理

集成测试建议：

- 每个测试文件使用独立 schema，或
- 每个测试在事务中执行并回滚，或
- 每个测试后按外键顺序 truncate。

禁止：

- 测试依赖固定自增 ID。
- 测试依赖执行顺序。
- 一个测试读取另一个测试创建的数据。

## 7. Fake 与 Mock 规则

推荐：

- 业务模块测试使用 fake repository。
- 外部服务使用 fake adapter。
- 时间使用 `FixedClock`。
- 随机数使用 `FixedRandom`。
- 权限使用 `FakeProjectPermissionPort`。

限制：

- 不 mock 被测模块内部私有函数。
- 不对 Prisma Client 做大量深层 mock；repository 行为用 fake 或真实集成测试覆盖。
- 不在单元测试里请求真实网络。

## 8. CI 执行顺序

建议流水线：

```text
1. install
2. lint
3. typecheck
4. test:unit
5. test:module
6. test:contract
7. test:integration
8. test:e2e
9. test:visual-smoke
```

阻塞策略：

- PR 必须通过 lint、typecheck、unit、module、contract。
- 合并到主分支必须通过 integration 和 E2E。
- visual smoke 可以先作为非阻塞检查，MVP 稳定后改为阻塞。

## 9. 覆盖率要求

MVP 建议门槛：

- domain 和 application：行覆盖率不低于 85%。
- shared validation schema：分支覆盖率不低于 90%。
- upload API 核心路径：必须有集成测试和 E2E。
- 权限判断：必须表驱动覆盖所有角色。

说明：

- 覆盖率不是唯一指标。
- 上传、权限、分享、文件校验这四类高风险逻辑必须人工确认测试用例完整。

## 10. 缺陷回归规则

任何线上或验收阶段发现的缺陷，修复时必须补一个最小回归测试。

归类方式：

- 纯规则错误：补 unit test。
- 模块编排错误：补 module test。
- adapter 或数据库错误：补 integration test。
- API 兼容性错误：补 contract test。
- 用户路径错误：补 E2E test。

## 11. Definition of Done

一个模块完成时必须满足：

- 模块 public service 有单元或模块测试。
- 模块依赖都通过 port 注入。
- 模块没有直接访问其他模块 repository。
- DTO 或 schema 有测试。
- 错误码有测试。
- 关键状态流转有表驱动测试。
- 如果模块包含 adapter，adapter 有集成测试。
- 如果模块暴露外部 API，OpenAPI contract test 已更新。

一个功能完成时必须满足：

- 相关模块测试通过。
- 上传或预览路径有 E2E 覆盖。
- 权限失败路径有测试。
- 文档中的 API 示例仍然有效。
