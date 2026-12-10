import { randomBytes, timingSafeEqual } from "node:crypto";

import type { PrismaClient } from "@verify-home/database";
import { ApiErrorCode } from "@verify-home/shared";

import {
  assertPasswordAcceptable,
  escapeLike,
  normalizeEmail,
  type ApiTokenService,
  type PasswordHasher
} from "../modules/auth/index.js";
import { normalizeProjectSlug } from "../modules/project/domain/value-objects.js";
import { HttpError } from "./http-utils.js";
import { AGENT_TOKEN_SCOPES } from "./workspace-routes.js";

const SETUP_LOCK_ID = 7_203_114;

export interface SetupInput {
  readonly code: string;
  readonly email: string;
  readonly password: string;
  readonly projectName: string;
  readonly projectSlug: string;
}

export interface SetupResult {
  readonly userId: string;
  readonly project: { readonly slug: string; readonly name: string };
  readonly apiToken: string;
}

/**
 * 首次设置：还没有任何人设置过密码时，凭启动日志里的一次性 code 创建管理员。
 * 没有 code 的话，服务一旦暴露到网络上，谁先打开页面谁就成了管理员。
 */
export class SetupService {
  readonly code = randomBytes(16).toString("hex");
  private completed = false;

  constructor(
    private readonly deps: {
      readonly prisma: PrismaClient;
      readonly apiTokenService: ApiTokenService;
      readonly passwordHasher: PasswordHasher;
    }
  ) {}

  async isRequired(): Promise<boolean> {
    if (!this.completed) {
      this.completed = (await this.countAccounts(this.deps.prisma)) > 0;
    }
    return !this.completed;
  }

  async complete(input: SetupInput): Promise<SetupResult> {
    if (!(await this.isRequired())) {
      throw alreadyCompleted();
    }
    if (!sameText(input.code.trim(), this.code)) {
      throw new HttpError({
        status: 403,
        code: ApiErrorCode.Forbidden,
        message: "Setup code is invalid"
      });
    }

    const email = normalizeEmail(input.email);
    assertPasswordAcceptable(input.password);
    const slug = normalizeProjectSlug(input.projectSlug);
    const name = input.projectName.trim();
    if (name.length === 0 || name.length > 160) {
      throw new HttpError({
        status: 400,
        code: ApiErrorCode.ValidationError,
        message: "Project name must be 1-160 characters"
      });
    }
    const passwordHash = await this.deps.passwordHasher.hash(input.password);

    const { user, project } = await this.deps.prisma.$transaction(async (tx) => {
      // 两个请求同时提交时只能有一个成功。
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SETUP_LOCK_ID})`;
      if ((await this.countAccounts(tx)) > 0) {
        throw alreadyCompleted();
      }
      // bootstrap API 可能已经建过没有密码的同名用户或项目，直接认领。
      const existing = await tx.user.findFirst({
        where: { email: { equals: escapeLike(email), mode: "insensitive" } },
        orderBy: { createdAt: "asc" }
      });
      const user =
        existing === null
          ? await tx.user.create({
              data: { email, displayName: email.split("@")[0]!.slice(0, 120), passwordHash }
            })
          : await tx.user.update({ where: { id: existing.id }, data: { passwordHash } });
      const project = await tx.project.upsert({
        where: { slug },
        update: { name },
        create: { slug, name }
      });
      await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: project.id, userId: user.id } },
        update: { role: "OWNER" },
        create: { projectId: project.id, userId: user.id, role: "OWNER" }
      });
      return { user, project };
    });
    this.completed = true;

    const token = await this.deps.apiTokenService.createToken(project.id, {
      name: "default",
      scopes: AGENT_TOKEN_SCOPES,
      createdByUserId: user.id
    });

    return {
      userId: user.id,
      project: { slug: project.slug, name: project.name },
      apiToken: token.token
    };
  }

  private countAccounts(prisma: Pick<PrismaClient, "user">): Promise<number> {
    return prisma.user.count({ where: { passwordHash: { not: null } } });
  }
}

function alreadyCompleted(): HttpError {
  return new HttpError({
    status: 409,
    code: ApiErrorCode.Conflict,
    message: "Setup has already been completed"
  });
}

function sameText(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
