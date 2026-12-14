import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { CreateGoalDto, UpdateGoalDto } from './dto/goal.dto.js';

export interface GoalView {
  id: string;
  name: string;
  targetMinor: bigint;
  targetDate: string | null;
  linkedAccountId: string | null;
  linkedAccountName: string | null;
  savedMinor: bigint;
  remainingMinor: bigint;
  percentSaved: number;
  achieved: boolean;
  daysLeft: number | null;
  monthlyNeededMinor: bigint | null;
}

@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
  ) {}

  private async view(
    goal: {
      id: string;
      name: string;
      targetMinor: bigint;
      targetDate: Date | null;
      linkedAccountId: string | null;
    },
    savedMinor: bigint,
    linkedAccountName: string | null,
  ): Promise<GoalView> {
    const remaining = goal.targetMinor - savedMinor;
    const percent =
      goal.targetMinor === 0n
        ? 0
        : Math.round((Number(savedMinor) / Number(goal.targetMinor)) * 1000) / 10;

    let daysLeft: number | null = null;
    let monthlyNeeded: bigint | null = null;
    if (goal.targetDate) {
      const ms = goal.targetDate.getTime() - Date.now();
      daysLeft = Math.ceil(ms / 86_400_000);
      const months = Math.max(1, Math.ceil(daysLeft / 30));
      monthlyNeeded = remaining > 0n ? (remaining + BigInt(months) - 1n) / BigInt(months) : 0n;
    }

    return {
      id: goal.id,
      name: goal.name,
      targetMinor: goal.targetMinor,
      targetDate: goal.targetDate ? goal.targetDate.toISOString().slice(0, 10) : null,
      linkedAccountId: goal.linkedAccountId,
      linkedAccountName,
      savedMinor,
      remainingMinor: remaining > 0n ? remaining : 0n,
      percentSaved: percent,
      achieved: savedMinor >= goal.targetMinor,
      daysLeft,
      monthlyNeededMinor: monthlyNeeded,
    };
  }

  async list(userId: string): Promise<GoalView[]> {
    const goals = await this.prisma.goal.findMany({
      where: { userId },
      include: { linkedAccount: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    // One balances call for every linked account.
    const balances = new Map<string, bigint>();
    if (goals.some((g) => g.linkedAccountId)) {
      const accounts = await this.accounts.list(userId, true);
      for (const a of accounts) {
        balances.set(a.id, a.balanceMinor);
      }
    }
    return Promise.all(
      goals.map((g) =>
        this.view(
          g,
          g.linkedAccountId ? (balances.get(g.linkedAccountId) ?? 0n) : 0n,
          g.linkedAccount?.name ?? null,
        ),
      ),
    );
  }

  async findOne(userId: string, id: string): Promise<GoalView> {
    const goal = await this.prisma.goal.findFirst({
      where: { id, userId },
      include: { linkedAccount: { select: { id: true, name: true } } },
    });
    if (!goal) {
      throw new NotFoundException('Goal not found');
    }
    const saved = goal.linkedAccountId
      ? (await this.accounts.findOne(userId, goal.linkedAccountId)).balanceMinor
      : 0n;
    return this.view(goal, saved, goal.linkedAccount?.name ?? null);
  }

  private async assertAccount(userId: string, accountId?: string): Promise<void> {
    if (!accountId) {
      return;
    }
    try {
      await this.accounts.findOne(userId, accountId);
    } catch {
      throw new BadRequestException('Linked account not found');
    }
  }

  async create(userId: string, dto: CreateGoalDto): Promise<GoalView> {
    await this.assertAccount(userId, dto.linkedAccountId);
    const goal = await this.prisma.goal.create({
      data: {
        userId,
        name: dto.name,
        targetMinor: BigInt(dto.targetMinor),
        targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
        linkedAccountId: dto.linkedAccountId ?? null,
      },
    });
    return this.findOne(userId, goal.id);
  }

  async update(userId: string, id: string, dto: UpdateGoalDto): Promise<GoalView> {
    await this.findOne(userId, id);
    if (dto.linkedAccountId !== undefined) {
      await this.assertAccount(userId, dto.linkedAccountId);
    }
    await this.prisma.goal.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.targetMinor !== undefined ? { targetMinor: BigInt(dto.targetMinor) } : {}),
        ...(dto.targetDate !== undefined ? { targetDate: new Date(dto.targetDate) } : {}),
        ...(dto.linkedAccountId !== undefined
          ? { linkedAccountId: dto.linkedAccountId }
          : {}),
      },
    });
    return this.findOne(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.goal.delete({ where: { id } });
  }
}
