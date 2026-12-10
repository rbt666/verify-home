import type { AddProjectMemberInput, ProjectMember } from "../../domain/entities.js";
import type { ProjectMemberRepository } from "../../ports/repositories.js";
import {
  mapPrismaProjectMember,
  toPrismaProjectMemberRole,
  type PrismaProjectMemberRecord,
  type PrismaProjectMemberRole
} from "./project-prisma-mappers.js";

interface PrismaProjectMemberDelegate {
  findUnique(args: {
    where: {
      projectId_userId: {
        projectId: string;
        userId: string;
      };
    };
  }): Promise<PrismaProjectMemberRecord | null>;
  upsert(args: {
    where: {
      projectId_userId: {
        projectId: string;
        userId: string;
      };
    };
    create: {
      projectId: string;
      userId: string;
      role: PrismaProjectMemberRole;
    };
    update: {
      role: PrismaProjectMemberRole;
    };
  }): Promise<PrismaProjectMemberRecord>;
}

export interface PrismaProjectMemberClient {
  readonly projectMember: PrismaProjectMemberDelegate;
}

export class PrismaProjectMemberRepository implements ProjectMemberRepository {
  constructor(private readonly prisma: PrismaProjectMemberClient) {}

  async findByProjectAndUser(projectId: string, userId: string): Promise<ProjectMember | null> {
    const record = await this.prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId
        }
      }
    });

    return record ? mapPrismaProjectMember(record) : null;
  }

  async addMember(input: AddProjectMemberInput): Promise<ProjectMember> {
    const role = toPrismaProjectMemberRole(input.role);
    const record = await this.prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId: input.projectId,
          userId: input.userId
        }
      },
      create: {
        projectId: input.projectId,
        userId: input.userId,
        role
      },
      update: {
        role
      }
    });

    return mapPrismaProjectMember(record);
  }
}
