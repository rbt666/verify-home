import { PrismaClient } from "@prisma/client";

export function createPrismaClient(
  options?: ConstructorParameters<typeof PrismaClient>[0]
): PrismaClient {
  return new PrismaClient(options);
}

export { PrismaClient };
export * from "@prisma/client";
