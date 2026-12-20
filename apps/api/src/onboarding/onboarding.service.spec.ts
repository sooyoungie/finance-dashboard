import { OnboardingService } from './onboarding.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

function makeService(over: Record<string, unknown> = {}) {
  const prisma = {
    user: { findUnique: vi.fn(), update: vi.fn() },
    ...over,
  };
  const service = new OnboardingService(prisma as unknown as PrismaService);
  return { service, prisma };
}

describe('OnboardingService', () => {
  it('returns the empty state when nothing is stored', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({ onboardingState: null });

    const state = await service.get('u1');

    expect(state).toEqual({ dismissed: false, goal: null, hintsSeen: [] });
  });

  it('repairs a malformed stored blob into the empty state', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      onboardingState: { dismissed: 'yes', goal: 'retire', hintsSeen: 4 },
    });

    const state = await service.get('u1');

    expect(state).toEqual({ dismissed: false, goal: null, hintsSeen: [] });
  });

  it('merges a patch onto the stored state and saves the result', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      onboardingState: {
        dismissed: true,
        goal: 'save',
        hintsSeen: ['budgets'],
      },
    });
    prisma.user.update.mockResolvedValue({});

    const state = await service.update('u1', { hintsSeen: ['budgets', 'goals'] });

    expect(state).toEqual({
      dismissed: true,
      goal: 'save',
      hintsSeen: ['budgets', 'goals'],
    });
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.onboardingState).toEqual(state);
    expect(data.onboardingUpdatedAt).toBeInstanceOf(Date);
  });

  it('stores a null goal when the client clears the choice', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      onboardingState: { dismissed: true, goal: 'spend', hintsSeen: [] },
    });
    prisma.user.update.mockResolvedValue({});

    const state = await service.update('u1', { goal: null });

    expect(state.goal).toBeNull();
  });
});
