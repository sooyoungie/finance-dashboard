import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { advance } from '../recurring/recurring.service.js';
import { CreateSubscriptionDto, UpdateSubscriptionDto } from './dto/subscription.dto.js';

const include = {
  account: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
} satisfies Prisma.SubscriptionInclude;

const DAY_MS = 86_400_000;

function startOfToday(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function daysUntil(date: Date): number {
  return Math.round((date.getTime() - startOfToday().getTime()) / DAY_MS);
}

export interface SubscriptionView {
  id: string;
  name: string;
  amountMinor: bigint;
  currency: string;
  accountId: string | null;
  accountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  frequency: string;
  interval: number;
  nextPaymentOn: string;
  reminderDays: number;
  isActive: boolean;
  notes: string | null;
  daysUntil: number;
  overdue: boolean;
  dueSoon: boolean;
  monthlyEquivalentMinor: bigint;
}

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  private view(
    sub: Prisma.SubscriptionGetPayload<{ include: typeof include }>,
  ): SubscriptionView {
    const days = daysUntil(sub.nextPaymentOn);
    // Normalise to a monthly figure so mixed cadences can be compared.
    const perMonth =
      sub.frequency === 'daily'
        ? 30
        : sub.frequency === 'weekly'
          ? 4
          : sub.frequency === 'monthly'
            ? 1
            : 1 / 12;
    const monthlyEquivalent =
      sub.frequency === 'yearly'
        ? (sub.amountMinor + 11n) / 12n
        : sub.amountMinor * BigInt(Math.max(1, Math.round(perMonth / sub.interval)));
    return {
      id: sub.id,
      name: sub.name,
      amountMinor: sub.amountMinor,
      currency: sub.currency,
      accountId: sub.accountId,
      accountName: sub.account?.name ?? null,
      categoryId: sub.categoryId,
      categoryName: sub.category?.name ?? null,
      frequency: sub.frequency,
      interval: sub.interval,
      nextPaymentOn: sub.nextPaymentOn.toISOString().slice(0, 10),
      reminderDays: sub.reminderDays,
      isActive: sub.isActive,
      notes: sub.notes,
      daysUntil: days,
      overdue: sub.isActive && days < 0,
      dueSoon: sub.isActive && days >= 0 && days <= sub.reminderDays,
      monthlyEquivalentMinor: monthlyEquivalent,
    };
  }

  async list(userId: string): Promise<SubscriptionView[]> {
    const items = await this.prisma.subscription.findMany({
      where: { userId },
      include,
      orderBy: [{ isActive: 'desc' }, { nextPaymentOn: 'asc' }],
    });
    return items.map((s) => this.view(s));
  }

  async findOne(userId: string, id: string): Promise<SubscriptionView> {
    const sub = await this.prisma.subscription.findFirst({
      where: { id, userId },
      include,
    });
    if (!sub) {
      throw new NotFoundException('Subscription not found');
    }
    return this.view(sub);
  }

  /** Active subscriptions due within `days` (overdue ones included), plus totals. */
  async reminders(userId: string, days = 7) {
    const horizon = new Date(startOfToday().getTime() + days * DAY_MS);
    const items = await this.prisma.subscription.findMany({
      where: { userId, isActive: true, nextPaymentOn: { lte: horizon } },
      include,
      orderBy: { nextPaymentOn: 'asc' },
    });
    const views = items.map((s) => this.view(s));
    return {
      days,
      count: views.length,
      totalMinor: views.reduce((sum, s) => sum + s.amountMinor, 0n),
      items: views,
    };
  }

  private async assertRefs(userId: string, accountId?: string, categoryId?: string) {
    if (accountId) {
      const account = await this.prisma.account.findFirst({
        where: { id: accountId, userId, deletedAt: null },
      });
      if (!account) {
        throw new BadRequestException('Account not found');
      }
    }
    if (categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: categoryId, userId },
      });
      if (!category) {
        throw new BadRequestException('Category not found');
      }
    }
  }

  async create(userId: string, dto: CreateSubscriptionDto): Promise<SubscriptionView> {
    await this.assertRefs(userId, dto.accountId, dto.categoryId);
    const sub = await this.prisma.subscription.create({
      data: {
        userId,
        name: dto.name,
        amountMinor: BigInt(dto.amountMinor),
        currency: dto.currency ?? 'IDR',
        accountId: dto.accountId ?? null,
        categoryId: dto.categoryId ?? null,
        frequency: dto.frequency ?? 'monthly',
        interval: dto.interval ?? 1,
        nextPaymentOn: new Date(dto.nextPaymentOn),
        reminderDays: dto.reminderDays ?? 3,
        notes: dto.notes ?? null,
        isActive: dto.isActive ?? true,
      },
      include,
    });
    return this.view(sub);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateSubscriptionDto,
  ): Promise<SubscriptionView> {
    await this.findOne(userId, id);
    await this.assertRefs(userId, dto.accountId, dto.categoryId);
    const sub = await this.prisma.subscription.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.amountMinor !== undefined ? { amountMinor: BigInt(dto.amountMinor) } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.accountId !== undefined ? { accountId: dto.accountId } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
        ...(dto.interval !== undefined ? { interval: dto.interval } : {}),
        ...(dto.nextPaymentOn !== undefined
          ? { nextPaymentOn: new Date(dto.nextPaymentOn) }
          : {}),
        ...(dto.reminderDays !== undefined ? { reminderDays: dto.reminderDays } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include,
    });
    return this.view(sub);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.subscription.delete({ where: { id } });
  }

  /**
   * Records the payment: creates an expense transaction when the subscription
   * has both an account and a category, then advances the next payment date.
   */
  async pay(userId: string, id: string) {
    const sub = await this.prisma.subscription.findFirst({ where: { id, userId }, include });
    if (!sub) {
      throw new NotFoundException('Subscription not found');
    }
    const paidOn = sub.nextPaymentOn;
    const next = advance(paidOn, sub.frequency, sub.interval);
    let transactionId: string | null = null;

    await this.prisma.$transaction(async (tx) => {
      if (sub.accountId && sub.categoryId) {
        const created = await tx.transaction.create({
          data: {
            userId,
            type: 'expense',
            accountId: sub.accountId,
            categoryId: sub.categoryId,
            amountMinor: sub.amountMinor,
            occurredOn: paidOn,
            note: sub.name,
          },
        });
        transactionId = created.id;
      }
      await tx.subscription.update({
        where: { id },
        data: { nextPaymentOn: next },
      });
    });

    return {
      subscription: await this.findOne(userId, id),
      paidOn: paidOn.toISOString().slice(0, 10),
      transactionId,
    };
  }
}
