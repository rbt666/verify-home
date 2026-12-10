import type { CreateProjectInput, Project } from "../domain/entities.js";
import { ProjectNotFoundError } from "../domain/errors.js";
import {
  normalizeProjectDescription,
  normalizeProjectName,
  normalizeProjectSlug
} from "../domain/value-objects.js";
import type { ProjectRepository } from "../ports/repositories.js";

export class ProjectService {
  constructor(private readonly projects: ProjectRepository) {}

  async getProjectBySlug(slug: string): Promise<Project> {
    const normalizedSlug = normalizeProjectSlug(slug);
    const project = await this.projects.findBySlug(normalizedSlug);

    if (!project) {
      throw new ProjectNotFoundError(`Project not found for slug: ${normalizedSlug}`);
    }

    return project;
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    return this.projects.create({
      slug: normalizeProjectSlug(input.slug),
      name: normalizeProjectName(input.name),
      description: normalizeProjectDescription(input.description)
    });
  }
}
