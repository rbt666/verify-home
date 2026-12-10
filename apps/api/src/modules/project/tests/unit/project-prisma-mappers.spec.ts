import { ProjectRole } from "@verify-home/shared";
import { describe, expect, it } from "vitest";

import {
  fromPrismaProjectMemberRole,
  toPrismaProjectMemberRole
} from "../../adapters/prisma/project-prisma-mappers.js";

describe("project Prisma mappers", () => {
  it("maps shared project roles to Prisma enum values", () => {
    expect(toPrismaProjectMemberRole(ProjectRole.Owner)).toBe("OWNER");
    expect(toPrismaProjectMemberRole(ProjectRole.Developer)).toBe("DEVELOPER");
    expect(toPrismaProjectMemberRole(ProjectRole.Reviewer)).toBe("REVIEWER");
    expect(toPrismaProjectMemberRole(ProjectRole.Viewer)).toBe("VIEWER");
  });

  it("maps Prisma enum values to shared project roles", () => {
    expect(fromPrismaProjectMemberRole("OWNER")).toBe(ProjectRole.Owner);
    expect(fromPrismaProjectMemberRole("DEVELOPER")).toBe(ProjectRole.Developer);
    expect(fromPrismaProjectMemberRole("REVIEWER")).toBe(ProjectRole.Reviewer);
    expect(fromPrismaProjectMemberRole("VIEWER")).toBe(ProjectRole.Viewer);
  });
});
