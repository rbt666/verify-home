import type { Requirement } from "../domain/entities.js";
import type { RequirementKey } from "../domain/value-objects.js";
import type {
  CreateRequirementRecord,
  RequirementRepository,
  UpdateRequirementRecord
} from "../ports/repositories.js";

export class FakeRequirementRepository implements RequirementRepository {
  private readonly requirements = new Map<string, Requirement>();
  private sequence = 0;

  constructor(initialRequirements: readonly Requirement[] = []) {
    initialRequirements.forEach((requirement) => {
      this.sequence += 1;
      this.requirements.set(toProjectKey(requirement.projectId, requirement.key), clone(requirement));
    });
  }

  async findByProjectAndKey(projectId: string, key: RequirementKey): Promise<Requirement | null> {
    return cloneOrNull(this.requirements.get(toProjectKey(projectId, key)));
  }

  async create(input: CreateRequirementRecord): Promise<Requirement> {
    const projectKey = toProjectKey(input.projectId, input.key);

    if (this.requirements.has(projectKey)) {
      throw new Error(`Duplicate requirement ${input.key} in project ${input.projectId}.`);
    }

    const now = new Date();
    const requirement: Requirement = {
      id: `requirement-${this.sequence + 1}`,
      projectId: input.projectId,
      key: input.key,
      title: input.title,
      description: input.description,
      sourceUrl: input.sourceUrl,
      status: input.status,
      createdAt: now,
      updatedAt: now
    };

    this.sequence += 1;
    this.requirements.set(projectKey, clone(requirement));

    return clone(requirement);
  }

  async update(id: string, input: UpdateRequirementRecord): Promise<Requirement> {
    const existingEntry = [...this.requirements.entries()].find(
      ([, requirement]) => requirement.id === id
    );

    if (!existingEntry) {
      throw new Error(`Requirement ${id} was not found.`);
    }

    const [projectKey, existing] = existingEntry;
    const updated: Requirement = {
      ...existing,
      title: input.title ?? existing.title,
      description: input.description !== undefined ? input.description : existing.description,
      sourceUrl: input.sourceUrl !== undefined ? input.sourceUrl : existing.sourceUrl,
      status: input.status ?? existing.status,
      updatedAt: new Date()
    };

    this.requirements.set(projectKey, clone(updated));

    return clone(updated);
  }

  all(): readonly Requirement[] {
    return [...this.requirements.values()].map(clone);
  }
}

function toProjectKey(projectId: string, key: string): string {
  return `${projectId}:${key}`;
}

function clone(requirement: Requirement): Requirement {
  return {
    ...requirement,
    createdAt: new Date(requirement.createdAt),
    updatedAt: new Date(requirement.updatedAt)
  };
}

function cloneOrNull(requirement: Requirement | undefined): Requirement | null {
  return requirement ? clone(requirement) : null;
}
