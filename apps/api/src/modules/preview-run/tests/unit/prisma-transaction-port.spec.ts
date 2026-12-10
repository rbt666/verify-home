import { describe, expect, it } from "vitest";

import {
  createPrismaTransactionAwareClient,
  PrismaTransactionPort
} from "../../adapters/prisma/prisma-transaction.port.js";

describe("PrismaTransactionPort", () => {
  it("routes delegate reads through the active transaction client", async () => {
    const target = {
      marker: {
        current: () => "root"
      },
      async $transaction<TResult>(operation: (tx: object) => Promise<TResult>): Promise<TResult> {
        return operation({
          marker: {
            current: () => "tx"
          }
        });
      }
    };
    const prisma = createPrismaTransactionAwareClient(target);
    const port = new PrismaTransactionPort(prisma);

    const value = await port.run(async () => prisma.marker.current());

    expect(value).toBe("tx");
    expect(prisma.marker.current()).toBe("root");
  });

  it("keeps nested transaction calls inside the active transaction client", async () => {
    const target = {
      marker: {
        current: () => "root"
      },
      async $transaction<TResult>(operation: (tx: object) => Promise<TResult>): Promise<TResult> {
        return operation({
          marker: {
            current: () => "tx"
          }
        });
      }
    };
    const prisma = createPrismaTransactionAwareClient(target);
    const port = new PrismaTransactionPort(prisma);

    const value = await port.run(async () =>
      prisma.$transaction(async () => prisma.marker.current())
    );

    expect(value).toBe("tx");
  });
});
