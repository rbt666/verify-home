import { RequirementStatus, type Requirement } from "../../domain/entities.js";
import { parseRequirementKey } from "../../domain/value-objects.js";
import type {
  CreateRequirementRecord,
  RequirementRepository,
  UpdateRequirementRecord
} from "../../ports/repositories.js";

type PrismaRequirementStatus = "ACTIVE" | "ARCHIVED";

type PrismaRequirementRecord = {
  id: string;
  projectId: string;
  key: string;
  title: string;
  description: string | null;
  sourceUrl: string | null;
  status: PrismaRequirementStatus;
  createdAt: Date;
  updatedAt: Date;
};

type PrismaRequirementCreateData = {
  projectId: string;
  key: string;
  title: string;
  description: string | null;
  sourceUrl: string | null;
  status: PrismaRequirementStatus;
};

type PrismaRequirementUpdateData = {
  title?: string;
  description?: string | null;
  sourceUrl?: string | null;
  status?: PrismaRequirementStatus;
};

export type PrismaRequirementClient = {
  requirement: {
    findUnique(args: {
      where: {
        projectId_key: {
          projectId: string;
          key: string;
        };
      };
    }): Promise<PrismaRequirementRecord | null>;
    create(args: { data: PrismaRequirementCreateData }): Promise<PrismaRequirementRecord>;
    update(args: {
      where: {
        id: string;
      };
      data: PrismaRequirementUpdateData;
    }): Promise<PrismaRequirementRecord>;
  };
};

export class PrismaRequirementRepository implements RequirementRepository {
  constructor(private readonly prisma: PrismaRequirementClient) {}

  async findByProjectAndKey(projectId: string, key: string): Promise<Requirement | null> {
    const requirement = await this.prisma.requirement.findUnique({
      where: {
        projectId_key: {
          projectId,
          key
        }
      }
    });

    return requirement ? toDomainRequirement(requirement) : null;
  }

  async create(input: CreateRequirementRecord): Promise<Requirement> {
    const requirement = await this.prisma.requirement.create({
      data: {
        projectId: input.projectId,
        key: input.key,
        title: input.title,
        description: input.description,
        sourceUrl: input.sourceUrl,
        status: toPrismaRequirementStatus(input.status)
      }
    });

    return toDomainRequirement(requirement);
  }

  async update(id: string, input: UpdateRequirementRecord): Promise<Requirement> {
    const data: PrismaRequirementUpdateData = {};

    if (input.title !== undefined) {
      data.title = input.title;
    }

    if (input.description !== undefined) {
      data.description = input.description;
    }

    if (input.sourceUrl !== undefined) {
      data.sourceUrl = input.sourceUrl;
    }

    if (input.status !== undefined) {
      data.status = toPrismaRequirementStatus(input.status);
    }

    const requirement = await this.prisma.requirement.update({
      where: {
        id
      },
      data
    });

    return toDomainRequirement(requirement);
  }
}

function toDomainRequirement(requirement: PrismaRequirementRecord): Requirement {
  return {
    id: requirement.id,
    projectId: requirement.projectId,
    key: parseRequirementKey(requirement.key),
    title: requirement.title,
    description: requirement.description,
    sourceUrl: requirement.sourceUrl,
    status: toDomainRequirementStatus(requirement.status),
    createdAt: requirement.createdAt,
    updatedAt: requirement.updatedAt
  };
}

function toDomainRequirementStatus(status: PrismaRequirementStatus): RequirementStatus {
  if (status === "ACTIVE") {
    return RequirementStatus.Active;
  }

  return RequirementStatus.Archived;
}

function toPrismaRequirementStatus(status: RequirementStatus): PrismaRequirementStatus {
  if (status === RequirementStatus.Active) {
    return "ACTIVE";
  }

  return "ARCHIVED";
}
