import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import type { Frequency, Prisma, TransactionType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateRecurringRuleDto, UpdateRecurringRuleDto } from './dto/recurring.dto.js';

const include = {
  account: { select: { id: true, name: true } },
  toAccount: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true, type: true } },
} satisfies Prisma.RecurringRuleInclude;

interface TemplateFields {
  type: TransactionType;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
}

/** Adds one interval of the given frequency to a date (UTC, date-only). */
export function advance(date: Date, frequency: Frequency, interval: number): Date {
  const next = new Date(date.getTime());
  switch (frequency) {
    case 'daily':
      next.setUTCDate(next.getUTCDate() + interval);
      break;
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + interval * 7);
      break;
    case 'monthly':
      next.setUTCMonth(next.getUTCMonth() + interval);
      break;
    case 'yearly':
      next.setUTCFullYear(next.getUTCFullYear() + interval);
      break;
  }
  return next;
}

@Injectable()
export class RecurringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecurringService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly prisma: PrismaService) {}

  /** Checks for due rules once after boot and then hourly. */
  onModuleInit(): void {
    void this.runDue().catch((err) => this.logger.warn(`runDue failed: ${err}`));
    this.timer = setInterval(
      () => void this.runDue().catch((err) => this.logger.warn(`runDue failed: ${err}`)),
      60 * 60 * 1000,
    );
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  private async assertValid(userId: string, f: TemplateFields): Promise<void> {
    const account = await this.prisma.account.findFirst({
      where: { id: f.accountId, userId, deletedAt: null },
    });
    if (!account) {
      throw new BadRequestException('Account not found');
    }

    if (f.type === 'transfer') {
      if (!f.toAccountId) {
        throw new BadRequestException('templateToAccountId is required for transfers');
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
      throw new BadRequestException('templateToAccountId is only allowed for transfers');
    }
    if (!f.categoryId) {
      throw new BadRequestException('templateCategoryId is required');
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

  list(userId: string) {
    return this.prisma.recurringRule.findMany({
      where: { userId },
      include,
      orderBy: [{ isActive: 'desc' }, { nextRunOn: 'asc' }],
    });
  }

  async findOne(userId: string, id: string) {
    const rule = await this.prisma.recurringRule.findFirst({
      where: { id, userId },
      include,
    });
    if (!rule) {
      throw new NotFoundException('Recurring rule not found');
    }
    return rule;
  }

  async create(userId: string, dto: CreateRecurringRuleDto) {
    const interval = dto.interval ?? 1;
    await this.assertValid(userId, {
      type: dto.templateType,
      accountId: dto.templateAccountId,
      toAccountId: dto.templateToAccountId,
      categoryId: dto.templateCategoryId,
    });
    const start = new Date(dto.startDate);
    return this.prisma.recurringRule.create({
      data: {
        userId,
        templateType: dto.templateType,
        templateAccountId: dto.templateAccountId,
        templateToAccountId:
          dto.templateType === 'transfer' ? dto.templateToAccountId : null,
        templateCategoryId:
          dto.templateType === 'transfer' ? null : dto.templateCategoryId,
        templateAmountMinor: BigInt(dto.templateAmountMinor),
        templateNote: dto.templateNote ?? null,
        frequency: dto.frequency,
        interval,
        startDate: start,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        nextRunOn: start,
      },
      include,
    });
  }

  async update(userId: string, id: string, dto: UpdateRecurringRuleDto) {
    const existing = await this.findOne(userId, id);
    const merged: TemplateFields = {
      type: (dto.templateType ?? existing.templateType) as TemplateFields['type'],
      accountId: dto.templateAccountId ?? existing.templateAccountId,
      toAccountId:
        dto.templateToAccountId !== undefined
          ? dto.templateToAccountId
          : existing.templateToAccountId,
      categoryId:
        dto.templateCategoryId !== undefined
          ? dto.templateCategoryId
          : existing.templateCategoryId,
    };
    await this.assertValid(userId, merged);
    return this.prisma.recurringRule.update({
      where: { id },
      data: {
        ...(dto.templateType !== undefined ? { templateType: dto.templateType } : {}),
        ...(dto.templateAccountId !== undefined
          ? { templateAccountId: dto.templateAccountId }
          : {}),
        ...(dto.templateAmountMinor !== undefined
          ? { templateAmountMinor: BigInt(dto.templateAmountMinor) }
          : {}),
        ...(dto.templateNote !== undefined ? { templateNote: dto.templateNote } : {}),
        ...(dto.frequency !== undefined ? { frequency: dto.frequency } : {}),
        ...(dto.interval !== undefined ? { interval: dto.interval } : {}),
        ...(dto.startDate !== undefined ? { startDate: new Date(dto.startDate) } : {}),
        ...(dto.endDate !== undefined ? { endDate: new Date(dto.endDate) } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        templateToAccountId:
          merged.type === 'transfer' ? merged.toAccountId : null,
        templateCategoryId:
          merged.type === 'transfer' ? null : merged.categoryId,
      },
      include,
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.recurringRule.delete({ where: { id } });
  }

  /**
   * Materialises every active rule that is due, catching up on missed runs.
   * Creating the transaction and advancing the rule happen in one transaction
   * so a crash can never duplicate a run.
   */
  async runDue(userId?: string): Promise<{ created: number }> {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const rules = await this.prisma.recurringRule.findMany({
      where: {
        isActive: true,
        nextRunOn: { lte: today },
        ...(userId ? { userId } : {}),
      },
    });

    let created = 0;
    for (const rule of rules) {
      await this.prisma.$transaction(async (tx) => {
        let runOn = rule.nextRunOn;
        let active = rule.isActive;
        // Catch up on every missed occurrence, capped to avoid runaway loops.
        for (let i = 0; i < 60 && active; i++) {
          if (rule.endDate && runOn > rule.endDate) {
            active = false;
            break;
          }
          if (runOn > today) {
            break;
          }
          await tx.transaction.create({
            data: {
              userId: rule.userId,
              type: rule.templateType,
              accountId: rule.templateAccountId,
              toAccountId: rule.templateToAccountId,
              categoryId: rule.templateCategoryId,
              amountMinor: rule.templateAmountMinor,
              occurredOn: runOn,
              note: rule.templateNote,
              recurringRuleId: rule.id,
            },
          });
          created += 1;
          runOn = advance(runOn, rule.frequency, rule.interval);
        }
        await tx.recurringRule.update({
          where: { id: rule.id },
          data: { nextRunOn: runOn, isActive: active },
        });
      });
    }
    return { created };
  }
}
