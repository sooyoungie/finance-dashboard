import { NotFoundException } from '@nestjs/common';
import { AccountsService } from './accounts.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const account = {
  id: 'a1',
  name: 'BCA',
  type: 'bank',
  logoKey: 'bca',
  currency: 'IDR',
  openingBalanceMinor: 100n,
  isArchived: false,
};

function makeService() {
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    account: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
  const service = new AccountsService(prisma as unknown as PrismaService);
  return { service, prisma };
}

describe('AccountsService', () => {
  it('maps the SQL-computed balance into the view as a bigint', async () => {
    const { service, prisma } = makeService();
    prisma.account.findMany.mockResolvedValue([account]);
    prisma.$queryRaw.mockResolvedValue([{ id: 'a1', balance_minor: '1500' }]);

    const [view] = await service.list('u1');

    expect(view.balanceMinor).toBe(1500n);
    expect(view.openingBalanceMinor).toBe(100n);
    expect(view.name).toBe('BCA');
  });

  it('defaults a missing balance row to zero', async () => {
    const { service, prisma } = makeService();
    prisma.account.findMany.mockResolvedValue([account]);
    prisma.$queryRaw.mockResolvedValue([]);

    const [view] = await service.list('u1');

    expect(view.balanceMinor).toBe(0n);
  });

  it('throws NotFound for an account of another user', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue(null);

    await expect(service.findOne('u1', 'a1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('creates with IDR and zero opening balance by default', async () => {
    const { service, prisma } = makeService();
    prisma.account.create.mockResolvedValue({ ...account, openingBalanceMinor: 0n });

    await service.create('u1', { name: 'BCA', type: 'bank' });

    expect(prisma.account.create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        name: 'BCA',
        type: 'bank',
        logoKey: null,
        currency: 'IDR',
        openingBalanceMinor: 0n,
      },
    });
  });

  it('soft deletes instead of removing the row', async () => {
    const { service, prisma } = makeService();
    prisma.account.findFirst.mockResolvedValue(account);

    await service.remove('u1', 'a1');

    const update = prisma.account.update.mock.calls[0][0];
    expect(update.where).toEqual({ id: 'a1' });
    expect(update.data.deletedAt).toBeInstanceOf(Date);
    expect(update.data.isArchived).toBe(true);
  });
});
