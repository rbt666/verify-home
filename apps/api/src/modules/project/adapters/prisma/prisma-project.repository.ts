import type { CreateProjectInput, Project } from "../../domain/entities.js";
import type { ProjectRepository } from "../../ports/repositories.js";
import { mapPrismaProject, type PrismaProjectRecord } from "./project-prisma-mappers.js";

interface PrismaProjectDelegate {
  findUnique(args: { where: { id: string } | { slug: string } }): Promise<PrismaProjectRecord | null>;
  create(args: { data: CreateProjectInput }): Promise<PrismaProjectRecord>;
}

export interface PrismaProjectClient {
  readonly project: PrismaProjectDelegate;
}

export class PrismaProjectRepository implements ProjectRepository {
  constructor(private readonly prisma: PrismaProjectClient) {}

  async findById(projectId: string): Promise<Project | null> {
    const record = await this.prisma.project.findUnique({
      where: {
        id: projectId
      }
    });

    return record ? mapPrismaProject(record) : null;
  }

  async findBySlug(slug: string): Promise<Project | null> {
    const record = await this.prisma.project.findUnique({
      where: {
        slug
      }
    });

    return record ? mapPrismaProject(record) : null;
  }

  async create(input: CreateProjectInput): Promise<Project> {
    const record = await this.prisma.project.create({
      data: input
    });

    return mapPrismaProject(record);
  }
}
