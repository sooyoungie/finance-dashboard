import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateOnboardingDto } from './dto/update-onboarding.dto.js';

export interface OnboardingState {
  dismissed: boolean;
  goal: 'spend' | 'save' | 'bills' | null;
  hintsSeen: string[];
}

const EMPTY: OnboardingState = { dismissed: false, goal: null, hintsSeen: [] };

function asState(value: unknown): OnboardingState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...EMPTY };
  }
  const v = value as Record<string, unknown>;
  return {
    dismissed: v.dismissed === true,
    goal:
      v.goal === 'spend' || v.goal === 'save' || v.goal === 'bills'
        ? v.goal
        : null,
    hintsSeen: Array.isArray(v.hintsSeen)
      ? v.hintsSeen.filter((h): h is string => typeof h === 'string')
      : [],
  };
}

/**
 * Onboarding state (welcome/checklist dismissal, goal choice, seen hints)
 * synced per user, so the web app's local `fd.onboarding` state follows the
 * user across devices. The client is authoritative: it merges this stored
 * state with its local copy and stores the merge back.
 */
@Injectable()
export class OnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<OnboardingState> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { onboardingState: true },
    });
    return asState(user?.onboardingState);
  }

  async update(userId: string, dto: UpdateOnboardingDto): Promise<OnboardingState> {
    const current = await this.get(userId);
    const next: OnboardingState = {
      dismissed: dto.dismissed ?? current.dismissed,
      goal: dto.goal !== undefined ? dto.goal : current.goal,
      hintsSeen: dto.hintsSeen ?? current.hintsSeen,
    };
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        onboardingState: next as unknown as Prisma.InputJsonObject,
        onboardingUpdatedAt: new Date(),
      },
    });
    return next;
  }
}
