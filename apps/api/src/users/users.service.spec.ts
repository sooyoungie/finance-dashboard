import { UsersService } from './users.service.js';
import type { AvatarService } from './avatar.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

function makeService(over: Record<string, unknown> = {}) {
  const prisma = {
    user: { findUnique: vi.fn(), update: vi.fn() },
    ...over,
  };
  const avatar = {
    upload: vi.fn(),
    remove: vi.fn(),
  };
  const service = new UsersService(
    prisma as unknown as PrismaService,
    avatar as unknown as AvatarService,
  );
  return { service, prisma };
}

describe('UsersService', () => {
  it('returns the stored profile with the theme normalized to a known key', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'demo@example.com',
      displayName: 'Demo User',
      theme: 'dark',
      avatarUpdatedAt: null,
    });

    const settings = await service.get('u1');

    expect(settings).toEqual({
      id: 'u1',
      email: 'demo@example.com',
      displayName: 'Demo User',
      theme: 'dark',
      avatarUrl: null,
    });
  });

  it('falls back to light on an unknown stored theme key', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'demo@example.com',
      displayName: null,
      theme: 'solarized',
      avatarUpdatedAt: null,
    });

    const settings = await service.get('u1');

    expect(settings.theme).toBe('light');
  });

  it('saves a trimmed display name and reports the saved settings back', async () => {
    const { service, prisma } = makeService();
    prisma.user.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'demo@example.com',
      displayName: 'Renamed',
      theme: 'light',
    });

    const settings = await service.update('u1', { displayName: '  Renamed  ' });

    expect(prisma.user.update.mock.calls[0][0].data).toEqual({
      displayName: 'Renamed',
    });
    expect(settings.displayName).toBe('Renamed');
  });

  it('stores null when the name is cleared', async () => {
    const { service, prisma } = makeService();
    prisma.user.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'demo@example.com',
      displayName: null,
      theme: 'light',
    });

    await service.update('u1', { displayName: '   ' });

    expect(prisma.user.update.mock.calls[0][0].data).toEqual({
      displayName: null,
    });
  });

  it('saves only the theme when that is the only field sent', async () => {
    const { service, prisma } = makeService();
    prisma.user.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'demo@example.com',
      displayName: 'Demo User',
      theme: 'dark',
    });

    const settings = await service.update('u1', { theme: 'dark' });

    expect(prisma.user.update.mock.calls[0][0].data).toEqual({ theme: 'dark' });
    expect(settings.theme).toBe('dark');
  });

  it('updates nothing when the patch is empty', async () => {
    const { service, prisma } = makeService();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'demo@example.com',
      displayName: 'Demo User',
      theme: 'light',
    });

    await service.update('u1', {});

    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
