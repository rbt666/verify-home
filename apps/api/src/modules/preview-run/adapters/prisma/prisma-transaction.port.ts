import { AsyncLocalStorage } from "node:async_hooks";

import type { TransactionPort } from "../../ports/repositories.js";

export interface PrismaTransactionClient {
  $transaction<TResult>(operation: (tx: object) => Promise<TResult>): Promise<TResult>;
}

const prismaTransactionStorage = new AsyncLocalStorage<object>();

export function createPrismaTransactionAwareClient<TClient extends object>(client: TClient): TClient {
  return new Proxy(client, {
    get(target, property, receiver) {
      const transaction = prismaTransactionStorage.getStore();

      if (property === "$transaction" && transaction !== undefined) {
        return async <TResult>(operation: (tx: object) => Promise<TResult>): Promise<TResult> =>
          prismaTransactionStorage.run(transaction, () => operation(transaction));
      }

      if (transaction !== undefined && property in transaction) {
        return Reflect.get(transaction, property, transaction);
      }

      const value = Reflect.get(target, property, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}

export class PrismaTransactionPort implements TransactionPort {
  public constructor(private readonly prisma: PrismaTransactionClient) {}

  public async run<TResult>(operation: () => Promise<TResult>): Promise<TResult> {
    return this.prisma.$transaction((transaction) =>
      prismaTransactionStorage.run(transaction, operation)
    );
  }
}
