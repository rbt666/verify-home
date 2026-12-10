import { randomBytes } from "node:crypto";

import { createPrismaClient } from "@verify-home/database";

import { PrismaCredentialRepository, ScryptPasswordHasher, normalizeEmail } from "../modules/auth/index.js";

/** 用法：node dist/apps/api/src/app/reset-password.js <email> */
const prisma = createPrismaClient();
try {
  const email = normalizeEmail(process.argv[2] ?? "");
  const account = await new PrismaCredentialRepository(prisma).findByEmail(email);
  if (account === null) {
    throw new Error(`No account found for ${email}`);
  }
  const password = randomBytes(12).toString("base64url");
  const passwordHash = await new ScryptPasswordHasher().hash(password);
  await prisma.$transaction([
    prisma.user.update({ where: { id: account.userId }, data: { passwordHash } }),
    prisma.userSession.deleteMany({ where: { userId: account.userId } })
  ]);
  console.log(`New password for ${email}: ${password}\nAll existing sessions were signed out.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
