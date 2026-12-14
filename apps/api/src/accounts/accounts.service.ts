import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateAccountDto } from './dto/create-account.dto.js';
import { UpdateAccountDto } from './dto/update-account.dto.js';

interface BalanceRow {
  id: string;
  balance_minor: bigint | string;
}

export interface AccountView {
  id: string;
  name: string;
  type: string;
  logoKey: string | null;
  currency: string;
  openingBalanceMinor: bigint;
  isArchived: boolean;
  balanceMinor: bigint;
}

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Balance = opening balance + income - expense - transfers out + transfers in.
   * Computed in SQL so it never drifts from the transactions.
   */
  private async balances(
    userId: string,
    accountId?: string,
  ): Promise<Map<string, bigint>> {
    const rows = accountId
      ? await this.prisma.$queryRaw<BalanceRow[]>`
          SELECT a.id,
            a.opening_balance_minor + COALESCE(SUM(CASE
              WHEN t.type = 'income'   AND t.account_id = a.id THEN t.amount_minor
              WHEN t.type = 'expense'  AND t.account_id = a.id THEN -t.amount_minor
              WHEN t.type = 'transfer' AND t.account_id = a.id THEN -t.amount_minor
              WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_minor
              ELSE 0 END), 0) AS balance_minor
          FROM accounts a
          LEFT JOIN transactions t
            ON (t.account_id = a.id OR t.to_account_id = a.id) AND t.deleted_at IS NULL
          WHERE a.user_id = ${userId}::uuid AND a.deleted_at IS NULL AND a.id = ${accountId}::uuid
          GROUP BY a.id
        `
      : await this.prisma.$queryRaw<BalanceRow[]>`
          SELECT a.id,
            a.opening_balance_minor + COALESCE(SUM(CASE
              WHEN t.type = 'income'   AND t.account_id = a.id THEN t.amount_minor
              WHEN t.type = 'expense'  AND t.account_id = a.id THEN -t.amount_minor
              WHEN t.type = 'transfer' AND t.account_id = a.id THEN -t.amount_minor
              WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_minor
              ELSE 0 END), 0) AS balance_minor
          FROM accounts a
          LEFT JOIN transactions t
            ON (t.account_id = a.id OR t.to_account_id = a.id) AND t.deleted_at IS NULL
          WHERE a.user_id = ${userId}::uuid AND a.deleted_at IS NULL
          GROUP BY a.id
        `;

    return new Map(rows.map((r) => [r.id, BigInt(r.balance_minor)]));
  }

  async list(userId: string, includeArchived = false): Promise<AccountView[]> {
    const accounts = await this.prisma.account.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      orderBy: { createdAt: 'asc' },
    });
    const balances = await this.balances(userId);
    return accounts.map((a) => this.toView(a, balances.get(a.id) ?? 0n));
  }

  async findOne(userId: string, id: string): Promise<AccountView> {
    const account = await this.prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }
    const balances = await this.balances(userId, id);
    return this.toView(account, balances.get(id) ?? 0n);
  }

  async create(userId: string, dto: CreateAccountDto): Promise<AccountView> {
    const account = await this.prisma.account.create({
      data: {
        userId,
        name: dto.name,
        type: dto.type,
        logoKey: dto.logoKey ?? null,
        currency: dto.currency ?? 'IDR',
        openingBalanceMinor: BigInt(dto.openingBalanceMinor ?? 0),
      },
    });
    return this.toView(account, account.openingBalanceMinor);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateAccountDto,
  ): Promise<AccountView> {
    await this.findOne(userId, id);
    const account = await this.prisma.account.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.logoKey !== undefined ? { logoKey: dto.logoKey } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.openingBalanceMinor !== undefined
          ? { openingBalanceMinor: BigInt(dto.openingBalanceMinor) }
          : {}),
      },
    });
    const balances = await this.balances(userId, id);
    return this.toView(account, balances.get(id) ?? 0n);
  }

  async archive(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.account.update({
      where: { id },
      data: { isArchived: true },
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    // Soft delete keeps history and balances recoverable.
    await this.prisma.account.update({
      where: { id },
      data: { deletedAt: new Date(), isArchived: true },
    });
  }

  private toView(
    account: {
      id: string;
      name: string;
      type: string;
      logoKey: string | null;
      currency: string;
      openingBalanceMinor: bigint;
      isArchived: boolean;
    },
    balanceMinor: bigint,
  ): AccountView {
    return {
      id: account.id,
      name: account.name,
      type: account.type,
      logoKey: account.logoKey,
      currency: account.currency,
      openingBalanceMinor: account.openingBalanceMinor,
      isArchived: account.isArchived,
      balanceMinor,
    };
  }
}
