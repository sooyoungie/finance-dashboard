import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateBudgetDto, UpdateBudgetDto } from './dto/budget.dto.js';

interface BudgetRow {
  id: string;
  limit_minor: bigint | string;
  spent_minor: bigint | string | null;
}

export interface BudgetView {  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string | null;
  month: string;
  limitMinor: bigint;
  spentMinor: bigint;
  remainingMinor: bigint;
  overLimit: boolean;
  percentUsed: number;
}

const n = (v: bigint | string | null | undefined): bigint => BigInt(v ?? 0);

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Normalises "2026-12" / "2026-12-01" into the first day of the month. */
  private monthStart(value: string): Date {
    const d = new Date(`${value.slice(0, 7)}-01T00:00:00.000Z`);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException('month must be like YYYY-MM');
    }
    return d;
  }

  async list(userId: string, month?: string): Promise<BudgetView[]> {
    const monthStart = this.monthStart(month ?? new Date().toISOString().slice(0, 7));
    const monthEnd = new Date(
      Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1),
    );

    const budgets = await this.prisma.budget.findMany({
      where: { userId, month: monthStart },
      include: { category: { select: { id: true, name: true, color: true } } },
      orderBy: { month: 'asc' },
    });

    const rows = await this.prisma.$queryRaw<BudgetRow[]>`
      SELECT b.id, b.limit_minor,
        COALESCE(SUM(CASE
          WHEN t.type = 'expense' AND t.category_id = b.category_id THEN t.amount_minor
          ELSE 0 END), 0) AS spent_minor
      FROM budgets b
      LEFT JOIN transactions t
        ON t.user_id = b.user_id
        AND t.deleted_at IS NULL
        AND t.category_id = b.category_id
        AND t.occurred_on >= ${monthStart}::date
        AND t.occurred_on < ${monthEnd}::date
      WHERE b.user_id = ${userId}::uuid AND b.month = ${monthStart}::date
      GROUP BY b.id, b.limit_minor
    `;

    const spent = new Map<string, bigint>(
      rows.map((r) => [r.id, n(r.spent_minor)]),
    );

    return budgets.map((b) => {
      const spentMinor = spent.get(b.id) ?? 0n;
      const remainingMinor = b.limitMinor - spentMinor;
      const percentUsed =
        b.limitMinor === 0n
          ? 0
          : Math.round((Number(spentMinor) / Number(b.limitMinor)) * 1000) / 10;
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.category.name,
        categoryColor: b.category.color,
        month: monthStart.toISOString().slice(0, 7),
        limitMinor: b.limitMinor,
        spentMinor,
        remainingMinor,
        overLimit: remainingMinor < 0n,
        percentUsed,
      };
    });
  }

  async create(userId: string, dto: CreateBudgetDto) {
    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, userId, type: 'expense' },
    });
    if (!category) {
      throw new BadRequestException('Expense category not found');
    }
    const month = this.monthStart(dto.month);
    try {
      return await this.prisma.budget.create({
        data: {
          userId,
          categoryId: dto.categoryId,
          month,
          limitMinor: BigInt(dto.limitMinor),
        },
      });
    } catch {
      throw new ConflictException('A budget already exists for that category and month');
    }
  }

  async update(userId: string, id: string, dto: UpdateBudgetDto) {
    await this.findOne(userId, id);
    const data: Record<string, unknown> = {};
    if (dto.limitMinor !== undefined) {
      data.limitMinor = BigInt(dto.limitMinor);
    }
    if (dto.month !== undefined) {
      data.month = this.monthStart(dto.month);
    }
    if (dto.categoryId !== undefined) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, userId, type: 'expense' },
      });
      if (!category) {
        throw new BadRequestException('Expense category not found');
      }
      data.categoryId = dto.categoryId;
    }
    try {
      return await this.prisma.budget.update({ where: { id }, data });
    } catch {
      throw new ConflictException('A budget already exists for that category and month');
    }
  }

  async findOne(userId: string, id: string) {
    const budget = await this.prisma.budget.findFirst({
      where: { id, userId },
    });
    if (!budget) {
      throw new NotFoundException('Budget not found');
    }
    return budget;
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.budget.delete({ where: { id } });
  }
}
