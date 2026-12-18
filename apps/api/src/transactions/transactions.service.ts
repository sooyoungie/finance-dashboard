import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseCsv, toCsv } from './csv.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { QueryTransactionsDto } from './dto/query-transactions.dto.js';
import { UpdateTransactionDto } from './dto/update-transaction.dto.js';

const include = {
  category: { select: { id: true, name: true, color: true, type: true } },
  account: { select: { id: true, name: true } },
  toAccount: { select: { id: true, name: true } },
} satisfies Prisma.TransactionInclude;

interface Fields {
  type: 'income' | 'expense' | 'transfer';
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
}

export const NO_ACCOUNT_MESSAGE =
  'Set up an account first before adding transactions';

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * A transaction always belongs to one of the user's accounts. A user who has
   * not set up an account yet is sent to create one instead of getting an
   * "Account not found" error for an account they were never able to pick.
   */
  private async assertAccountSetup(userId: string): Promise<void> {
    const account = await this.prisma.account.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true },
    });
    if (!account) {
      throw new BadRequestException(NO_ACCOUNT_MESSAGE);
    }
  }

  /** Enforces the domain rules: transfers are not expenses; categories match type. */
  private async assertValid(userId: string, f: Fields): Promise<void> {
    const account = await this.prisma.account.findFirst({
      where: { id: f.accountId, userId, deletedAt: null },
    });
    if (!account) {
      throw new BadRequestException('Account not found');
    }

    if (f.type === 'transfer') {
      if (!f.toAccountId) {
        throw new BadRequestException('toAccountId is required for transfers');
      }
      if (f.toAccountId === f.accountId) {
        throw new BadRequestException('Transfer accounts must differ');
      }
      if (f.categoryId) {
        throw new BadRequestException('Transfers cannot have a category');
      }
      const to = await this.prisma.account.findFirst({
        where: { id: f.toAccountId, userId, deletedAt: null },
      });
      if (!to) {
        throw new BadRequestException('Destination account not found');
      }
      return;
    }

    if (f.toAccountId) {
      throw new BadRequestException('toAccountId is only allowed for transfers');
    }
    if (!f.categoryId) {
      throw new BadRequestException('categoryId is required');
    }
    const category = await this.prisma.category.findFirst({
      where: { id: f.categoryId, userId },
    });
    if (!category) {
      throw new BadRequestException('Category not found');
    }
    const expected = f.type === 'income' ? 'income' : 'expense';
    if (category.type !== expected) {
      throw new BadRequestException(`Category type must be ${expected}`);
    }
  }

  async create(userId: string, dto: CreateTransactionDto) {
    await this.assertAccountSetup(userId);
    await this.assertValid(userId, dto);
    const isTransfer = dto.type === 'transfer';
    return this.prisma.transaction.create({
      data: {
        userId,
        type: dto.type,
        accountId: dto.accountId,
        toAccountId: isTransfer ? dto.toAccountId : null,
        categoryId: isTransfer ? null : dto.categoryId,
        amountMinor: BigInt(dto.amountMinor),
        occurredOn: new Date(dto.occurredOn),
        note: dto.note ?? null,
        tags: dto.tags ?? [],
      },
      include,
    });
  }

  async list(userId: string, query: QueryTransactionsDto) {
    const occurredOn: Prisma.DateTimeFilter = {};
    if (query.from) {
      occurredOn.gte = new Date(query.from);
    }
    if (query.to) {
      occurredOn.lte = new Date(query.to);
    }

    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
      ...(query.from || query.to ? { occurredOn } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.q ? { note: { contains: query.q, mode: 'insensitive' } } : {}),
      ...(query.accountId
        ? {
            OR: [
              { accountId: query.accountId },
              { toAccountId: query.accountId },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include,
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        skip: query.skip,
        take: query.limit,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  }

  private exportQuery(query: QueryTransactionsDto): Prisma.TransactionWhereInput {
    const occurredOn: Prisma.DateTimeFilter = {};
    if (query.from) {
      occurredOn.gte = new Date(query.from);
    }
    if (query.to) {
      occurredOn.lte = new Date(query.to);
    }
    return {
      ...(query.from || query.to ? { occurredOn } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.q ? { note: { contains: query.q, mode: 'insensitive' } } : {}),
      ...(query.accountId
        ? { OR: [{ accountId: query.accountId }, { toAccountId: query.accountId }] }
        : {}),
    };
  }

  /** Exports matching transactions as RFC 4180 CSV. Amounts are integer minor units. */
  async exportCsv(userId: string, query: QueryTransactionsDto): Promise<string> {
    const rows = await this.prisma.transaction.findMany({
      where: { userId, deletedAt: null, ...this.exportQuery(query) },
      include,
      orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }],
      take: 100_000,
    });
    const header = [
      'date',
      'type',
      'amount_minor',
      'account',
      'category',
      'to_account',
      'note',
    ];
    const body = rows.map((t) => [
      t.occurredOn.toISOString().slice(0, 10),
      t.type,
      t.amountMinor,
      t.account?.name ?? '',
      t.category?.name ?? '',
      t.toAccount?.name ?? '',
      t.note ?? '',
    ]);
    return toCsv([header, ...body]);
  }

  /**
   * Imports transactions from CSV. Every row is validated independently and
   * only valid rows are written, so one bad line never aborts the batch.
   */
  async importCsv(
    userId: string,
    csvText: string,
  ): Promise<{
    imported: number;
    skipped: number;
    errors: { line: number; message: string }[];
  }> {
    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      throw new BadRequestException('The CSV is empty');
    }
    const header = rows[0].map((c) => c.trim().toLowerCase());
    const col = (name: string) => header.indexOf(name);

    const accounts = await this.prisma.account.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (accounts.length === 0) {
      throw new BadRequestException(
        'Set up an account first before importing transactions',
      );
    }
    const categories = await this.prisma.category.findMany({
      where: { userId },
      select: { id: true, name: true, type: true },
    });
    const accountByName = new Map(accounts.map((a) => [a.name.toLowerCase(), a.id]));
    const categoryByName = new Map(
      categories.map((c) => [c.name.toLowerCase(), { id: c.id, type: c.type }]),
    );

    const errors: { line: number; message: string }[] = [];
    let imported = 0;
    let skipped = 0;

    for (let i = 1; i < rows.length; i++) {
      const line = i + 1;
      const r = rows[i];
      const get = (name: string): string => {
        const c = col(name);
        return c >= 0 ? (r[c] ?? '').trim() : '';
      };

      const type = get('type') as 'income' | 'expense' | 'transfer';
      const date = get('date');
      const amountRaw = get('amount_minor');
      const accountName = get('account');
      const toAccountName = get('to_account');
      const categoryName = get('category');
      const note = get('note');

      // Skip totally empty rows (common trailing line in editors).
      if (!type && !date && !amountRaw && !accountName && !categoryName && !note) {
        skipped += 1;
        continue;
      }

      if (!['income', 'expense', 'transfer'].includes(type)) {
        errors.push({ line, message: `unknown type "${type}"` });
        continue;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        errors.push({ line, message: `invalid date "${date}" (expected YYYY-MM-DD)` });
        continue;
      }
      const amount = Number(amountRaw);
      if (!Number.isInteger(amount) || amount <= 0) {
        errors.push({ line, message: `invalid amount "${amountRaw}"` });
        continue;
      }

      const accountId = accountByName.get(accountName.toLowerCase());
      if (!accountId) {
        errors.push({ line, message: `account "${accountName}" not found` });
        continue;
      }

      let toAccountId: string | null = null;
      if (type === 'transfer') {
        if (!toAccountName) {
          errors.push({ line, message: 'transfer needs to_account' });
          continue;
        }
        toAccountId = accountByName.get(toAccountName.toLowerCase()) ?? null;
        if (!toAccountId || toAccountId === accountId) {
          errors.push({
            line,
            message: `destination "${toAccountName}" invalid or same as source`,
          });
          continue;
        }
        await this.prisma.transaction.create({
          data: {
            userId,
            type,
            accountId,
            toAccountId,
            categoryId: null,
            amountMinor: BigInt(amount),
            occurredOn: new Date(date),
            note: note || null,
          },
        });
        imported += 1;
        continue;
      }

      const cat = categoryName
        ? categoryByName.get(categoryName.toLowerCase())
        : undefined;
      if (!cat) {
        errors.push({ line, message: `category "${categoryName}" not found` });
        continue;
      }
      const expected = type === 'income' ? 'income' : 'expense';
      if (cat.type !== expected) {
        errors.push({ line, message: `category type must be ${expected}` });
        continue;
      }
      await this.prisma.transaction.create({
        data: {
          userId,
          type,
          accountId,
          categoryId: cat.id,
          amountMinor: BigInt(amount),
          occurredOn: new Date(date),
          note: note || null,
        },
      });
      imported += 1;
    }

    return { imported, skipped, errors };
  }

  async findOne(userId: string, id: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
      include,
    });
    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }
    return tx;
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto) {
    const existing = await this.findOne(userId, id);
    // An edit may change the type. The field that belonged to the old type must
    // not be carried over, or the domain check rejects the edit: an expense
    // turned into a transfer would keep its old category, and a transfer turned
    // into an expense would keep its old destination account.
    const type = (dto.type ?? existing.type) as Fields['type'];
    if (type !== 'transfer' && dto.toAccountId !== undefined) {
      throw new BadRequestException('toAccountId is only allowed for transfers');
    }
    if (type === 'transfer' && dto.categoryId !== undefined) {
      throw new BadRequestException('Transfers cannot have a category');
    }
    const merged: Fields = {
      type,
      accountId: dto.accountId ?? existing.accountId,
      toAccountId:
        type === 'transfer' ? (dto.toAccountId ?? existing.toAccountId) : null,
      categoryId:
        type === 'transfer' ? null : (dto.categoryId ?? existing.categoryId),
    };
    await this.assertValid(userId, merged);

    const isTransfer = merged.type === 'transfer';
    return this.prisma.transaction.update({
      where: { id },
      data: {
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.accountId !== undefined ? { accountId: dto.accountId } : {}),
        ...(dto.amountMinor !== undefined
          ? { amountMinor: BigInt(dto.amountMinor) }
          : {}),
        ...(dto.occurredOn !== undefined
          ? { occurredOn: new Date(dto.occurredOn) }
          : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
        toAccountId: isTransfer ? merged.toAccountId : null,
        categoryId: isTransfer ? null : merged.categoryId,
      },
      include,
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.transaction.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
