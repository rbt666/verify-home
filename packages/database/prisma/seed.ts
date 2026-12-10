import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.upsert({
    where: {
      email: "demo@verify-home.local"
    },
    update: {
      displayName: "Verify Home Demo"
    },
    create: {
      email: "demo@verify-home.local",
      displayName: "Verify Home Demo"
    }
  });

  const project = await prisma.project.upsert({
    where: {
      slug: "verify-home"
    },
    update: {
      name: "Verify Home",
      description: "Demo project for preview acceptance workflows."
    },
    create: {
      slug: "verify-home",
      name: "Verify Home",
      description: "Demo project for preview acceptance workflows."
    }
  });

  await prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId: project.id,
        userId: user.id
      }
    },
    update: {
      role: "OWNER"
    },
    create: {
      projectId: project.id,
      userId: user.id,
      role: "OWNER"
    }
  });

  await prisma.requirement.upsert({
    where: {
      projectId_key: {
        projectId: project.id,
        key: "REQ-001"
      }
    },
    update: {
      title: "Demo login preview",
      description: "Example requirement used by the database seed."
    },
    create: {
      projectId: project.id,
      key: "REQ-001",
      title: "Demo login preview",
      description: "Example requirement used by the database seed."
    }
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
