/**
 * Creates (or resets) a demo account full of sample data so the web app can be
 * explored without entering everything by hand.
 *
 * Run with: npm run seed:demo
 * Login:    demo@example.com / Demo1234!
 */
import 'dotenv/config';
import 'reflect-metadata';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { PrismaClient } from './generated/prisma/client.js';
import { DEFAULT_CATEGORIES } from './auth/auth.service.js';

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'Demo1234!';

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DATABASE_URL ??
      'postgresql://finance:change_me_in_local@127.0.0.1:5432/finance_dashboard?schema=public',
  }),
});

const CATEGORY_COLORS: Record<string, string> = {
  Salary: '#2e7d32',
  'Other income': '#66bb6a',
  Food: '#ef5350',
  Transport: '#42a5f5',
  Housing: '#8d6e63',
  Utilities: '#ffa726',
  Shopping: '#ab47bc',
  Health: '#26a69a',
  Entertainment: '#ec407a',
  'Other expense': '#78909c',
};

const day = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const daysAgo = (n: number) => day(new Date(Date.now() - n * 86_400_000));
const daysFromNow = (n: number) => day(new Date(Date.now() + n * 86_400_000));
const firstOfMonth = (offset: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
};

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    // Cascades remove accounts, categories, transactions, budgets, assets, ...
    await prisma.user.delete({ where: { id: existing.id } });
    console.log('Removed the previous demo user and its data.');
  }

  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const user = await prisma.user.create({
    data: {
      email: DEMO_EMAIL,
      passwordHash,
      displayName: 'Demo User',
      baseCurrency: 'IDR',
      timezone: 'Asia/Jakarta',
    },
  });
  const userId = user.id;

  const categories = new Map<string, string>();
  for (const c of DEFAULT_CATEGORIES) {
    const created = await prisma.category.create({
      data: {
        userId,
        name: c.name,
        type: c.type,
        color: CATEGORY_COLORS[c.name] ?? null,
        isDefault: true,
      },
    });
    categories.set(`${c.type}:${c.name}`, created.id);
  }
  const cat = (type: 'income' | 'expense', name: string) => categories.get(`${type}:${name}`)!;

  const bca = await prisma.account.create({
    data: {
      userId,
      name: 'BCA',
      type: 'bank',
      logoKey: 'bca',
      openingBalanceMinor: 15_000_000n,
    },
  });
  const cash = await prisma.account.create({
    data: { userId, name: 'Cash', type: 'cash', openingBalanceMinor: 500_000n },
  });
  const gopay = await prisma.account.create({
    data: {
      userId,
      name: 'GoPay',
      type: 'ewallet',
      logoKey: 'gopay',
      openingBalanceMinor: 250_000n,
    },
  });

  const tx = (
    type: 'income' | 'expense' | 'transfer',
    accountId: string,
    amountMinor: number,
    occurredOn: Date,
    opts: { categoryId?: string; toAccountId?: string; note?: string } = {},
  ) =>
    prisma.transaction.create({
      data: {
        userId,
        type,
        accountId,
        toAccountId: opts.toAccountId ?? null,
        categoryId: opts.categoryId ?? null,
        amountMinor: BigInt(amountMinor),
        occurredOn,
        note: opts.note ?? null,
      },
    });

  // Four months of activity so charts and month-over-month insights have data.
  for (let m = 3; m >= 0; m--) {
    const base = firstOfMonth(-m);
    const d = (n: number) => new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), n));

    await tx('income', bca.id, 12_000_000, d(25), {
      categoryId: cat('income', 'Salary'),
      note: 'Monthly salary',
    });
    await tx('expense', bca.id, 3_500_000, d(1), {
      categoryId: cat('expense', 'Housing'),
      note: 'Rent',
    });
    await tx('expense', bca.id, 450_000, d(4), {
      categoryId: cat('expense', 'Utilities'),
      note: 'Electricity',
    });
    await tx('expense', gopay.id, 180_000, d(6), {
      categoryId: cat('expense', 'Transport'),
      note: 'Fuel',
    });
    await tx('expense', bca.id, 620_000 + m * 30_000, d(9), {
      categoryId: cat('expense', 'Food'),
      note: 'Groceries',
    });
    await tx('expense', cash.id, 95_000, d(12), {
      categoryId: cat('expense', 'Food'),
      note: 'Lunch',
    });
    await tx('expense', bca.id, 240_000 + m * 15_000, d(17), {
      categoryId: cat('expense', 'Entertainment'),
      note: 'Movie night',
    });
    await tx('expense', gopay.id, 310_000, d(20), {
      categoryId: cat('expense', 'Shopping'),
      note: 'Online order',
    });
    await tx('transfer', bca.id, 500_000, d(2), {
      toAccountId: cash.id,
      note: 'Cash withdrawal',
    });
    if (m % 2 === 0) {
      await tx('income', bca.id, 1_250_000, d(15), {
        categoryId: cat('income', 'Other income'),
        note: 'Freelance project',
      });
    }
  }

  const month = firstOfMonth(0);
  const budgets: [string, number][] = [
    [cat('expense', 'Food'), 2_000_000],
    [cat('expense', 'Entertainment'), 1_000_000],
    [cat('expense', 'Transport'), 800_000],
    [cat('expense', 'Shopping'), 1_500_000],
  ];
  for (const [categoryId, limitMinor] of budgets) {
    await prisma.budget.create({
      data: { userId, categoryId, month, limitMinor: BigInt(limitMinor) },
    });
  }

  await prisma.recurringRule.create({
    data: {
      userId,
      templateType: 'expense',
      templateAccountId: bca.id,
      templateCategoryId: cat('expense', 'Housing'),
      templateAmountMinor: 3_500_000n,
      templateNote: 'Rent',
      frequency: 'monthly',
      interval: 1,
      startDate: firstOfMonth(1),
      nextRunOn: firstOfMonth(1),
    },
  });
  await prisma.recurringRule.create({
    data: {
      userId,
      templateType: 'income',
      templateAccountId: bca.id,
      templateCategoryId: cat('income', 'Salary'),
      templateAmountMinor: 12_000_000n,
      templateNote: 'Salary',
      frequency: 'monthly',
      interval: 1,
      startDate: firstOfMonth(1),
      nextRunOn: firstOfMonth(1),
    },
  });

  await prisma.goal.create({
    data: {
      userId,
      name: 'Emergency fund',
      targetMinor: 50_000_000n,
      targetDate: new Date(Date.UTC(new Date().getUTCFullYear() + 1, 5, 30)),
      linkedAccountId: bca.id,
    },
  });
  await prisma.goal.create({
    data: {
      userId,
      name: 'New laptop',
      targetMinor: 20_000_000n,
      targetDate: new Date(
        Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 8, 1),
      ),
    },
  });

  await prisma.exchangeRate.create({
    data: { userId, currency: 'USD', rate: 16_250.5, asOf: day(new Date()) },
  });

  await prisma.subscription.createMany({
    data: [
      {
        userId,
        name: 'Netflix',
        amountMinor: 186_000n,
        accountId: bca.id,
        categoryId: cat('expense', 'Entertainment'),
        frequency: 'monthly',
        interval: 1,
        nextPaymentOn: daysFromNow(2),
        reminderDays: 3,
      },
      {
        userId,
        name: 'Spotify',
        amountMinor: 54_990n,
        accountId: gopay.id,
        categoryId: cat('expense', 'Entertainment'),
        frequency: 'monthly',
        interval: 1,
        nextPaymentOn: daysFromNow(10),
        reminderDays: 5,
      },
      {
        userId,
        name: 'Cloud storage',
        amountMinor: 1_200_000n,
        accountId: bca.id,
        categoryId: cat('expense', 'Utilities'),
        frequency: 'yearly',
        interval: 1,
        nextPaymentOn: daysFromNow(40),
        reminderDays: 7,
      },
    ],
  });

  const bbca = await prisma.asset.create({
    data: { userId, type: 'stock', name: 'Bank Central Asia', tickerOrCode: 'BBCA' },
  });
  const fund = await prisma.asset.create({
    data: { userId, type: 'mutual_fund', name: 'Sucorinvest Money Market', tickerOrCode: 'SUCOR-MMF' },
  });

  await prisma.assetPrice.createMany({
    data: [
      { assetId: bbca.id, priceMinor: 92_000n, pricedOn: daysAgo(1), source: 'manual' },
      { assetId: bbca.id, priceMinor: 88_500n, pricedOn: daysAgo(40), source: 'manual' },
      { assetId: fund.id, priceMinor: 1_350n, pricedOn: daysAgo(1), source: 'manual' },
    ],
  });

  await prisma.investmentTransaction.createMany({
    data: [
      {
        userId,
        assetId: bbca.id,
        type: 'buy',
        units: 100,
        pricePerUnit: 85_000,
        amountMinor: 8_500_000n,
        feeMinor: 15_000n,
        occurredOn: daysAgo(90),
        fundingAccountId: bca.id,
      },
      {
        userId,
        assetId: bbca.id,
        type: 'dividend',
        units: 0,
        pricePerUnit: 0,
        amountMinor: 120_000n,
        feeMinor: 0n,
        occurredOn: daysAgo(20),
        fundingAccountId: bca.id,
      },
      {
        userId,
        assetId: fund.id,
        type: 'buy',
        units: 1500.25,
        pricePerUnit: 1_200,
        amountMinor: 1_800_300n,
        feeMinor: 0n,
        occurredOn: daysAgo(60),
        fundingAccountId: bca.id,
      },
    ],
  });

  console.log('\nDemo account ready');
  console.log(`  email:    ${DEMO_EMAIL}`);
  console.log(`  password: ${DEMO_PASSWORD}`);
  console.log('  3 accounts, 4 months of transactions, budgets, recurring rules, 2 assets, 2 goals,');
  console.log('  3 subscriptions, and a USD exchange rate.\n');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
