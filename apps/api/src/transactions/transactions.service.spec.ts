import { BadRequestException } from '@nestjs/common';
import { TransactionsService } from './transactions.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTransactionDto } from './dto/create-transaction.dto.js';

function makeService() {
  const prisma = {
    account: { findFirst: vi.fn() },
    category: { findFirst: vi.fn() },
    transaction: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  };
  const service = new TransactionsService(prisma as unknown as PrismaService);
  return { service, prisma };
}

const base = {
  accountId: 'acc-1',
  amountMinor: 25000,
  occurredOn: '2026-12-13',
};

describe('TransactionsService.create validation', () => {
  it('rejects a transfer without a destination account', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });

    const dto = { ...base, type: 'transfer' } as CreateTransactionDto;

    await expect(service.create('u1', dto)).rejects.toThrow(
      'toAccountId is required for transfers',
    );
    expect(prisma.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects a transfer to the same account', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });

    const dto = {
      ...base,
      type: 'transfer',
      toAccountId: 'acc-1',
    } as CreateTransactionDto;

    await expect(service.create('u1', dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects a transfer that carries a category', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });

    const dto = {
      ...base,
      type: 'transfer',
      toAccountId: 'acc-2',
      categoryId: 'cat-1',
    } as CreateTransactionDto;

    await expect(service.create('u1', dto)).rejects.toThrow(
      'Transfers cannot have a category',
    );
  });

  it('rejects an expense using an income category', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });
    prisma.category.findFirst.mockResolvedValue({ id: 'cat-1', type: 'income' });

    const dto = {
      ...base,
      type: 'expense',
      categoryId: 'cat-1',
    } as CreateTransactionDto;

    await expect(service.create('u1', dto)).rejects.toThrow(
      'Category type must be expense',
    );
  });

  it('sends a user with no accounts to set one up before creating a transaction', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue(null);

    const dto = { ...base, type: 'income' } as CreateTransactionDto;

    await expect(service.create('u1', dto)).rejects.toThrow(
      'Set up an account first before adding transactions',
    );
    expect(prisma.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects an account that does not belong to the user', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValueOnce({ id: 'a-setup' });
    prisma.account.findFirst.mockResolvedValue(null);

    const dto = { ...base, type: 'income', categoryId: 'cat-1' } as CreateTransactionDto;

    await expect(service.create('u1', dto)).rejects.toThrow('Account not found');
  });

  it('creates a transfer with the category cleared and amounts as bigint', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });
    prisma.transaction.create.mockResolvedValue({ id: 'tx-1' });

    await service.create('u1', {
      ...base,
      type: 'transfer',
      toAccountId: 'acc-2',
    } as CreateTransactionDto);

    const data = prisma.transaction.create.mock.calls[0][0].data;
    expect(data.amountMinor).toBe(25000n);
    expect(data.categoryId).toBeNull();
    expect(data.toAccountId).toBe('acc-2');
    expect(data.userId).toBe('u1');
  });
});

describe('TransactionsService.update when the type changes', () => {
  const existingExpense = {
    id: 'tx-1',
    type: 'expense',
    accountId: 'acc-1',
    toAccountId: null,
    categoryId: 'cat-1',
  };

  it('turns an expense into a transfer without keeping its category', async () => {
    const { service, prisma } = makeService();
    prisma.transaction.findFirst.mockResolvedValue(existingExpense);
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });
    prisma.transaction.update.mockResolvedValue({ id: 'tx-1' });

    await service.update('u1', 'tx-1', {
      type: 'transfer',
      toAccountId: 'acc-2',
    });

    const data = prisma.transaction.update.mock.calls[0][0].data;
    expect(data.type).toBe('transfer');
    expect(data.toAccountId).toBe('acc-2');
    expect(data.categoryId).toBeNull();
  });

  it('turns a transfer into an expense without keeping its destination', async () => {
    const { service, prisma } = makeService();
    prisma.transaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      type: 'transfer',
      accountId: 'acc-1',
      toAccountId: 'acc-2',
      categoryId: null,
    });
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });
    prisma.category.findFirst.mockResolvedValue({ id: 'cat-1', type: 'expense' });
    prisma.transaction.update.mockResolvedValue({ id: 'tx-1' });

    await service.update('u1', 'tx-1', {
      type: 'expense',
      categoryId: 'cat-1',
    });

    const data = prisma.transaction.update.mock.calls[0][0].data;
    expect(data.type).toBe('expense');
    expect(data.categoryId).toBe('cat-1');
    expect(data.toAccountId).toBeNull();
  });

  it('still updates the note on an unchanged type', async () => {
    const { service, prisma } = makeService();
    prisma.transaction.findFirst.mockResolvedValue(existingExpense);
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1' });
    prisma.category.findFirst.mockResolvedValue({ id: 'cat-1', type: 'expense' });
    prisma.transaction.update.mockResolvedValue({ id: 'tx-1' });

    await service.update('u1', 'tx-1', { note: 'Quick add' });

    const data = prisma.transaction.update.mock.calls[0][0].data;
    expect(data.note).toBe('Quick add');
    expect(data.categoryId).toBe('cat-1');
    expect(data.toAccountId).toBeNull();
  });
});
