import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AccountsModule } from './accounts/accounts.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { TransactionsModule } from './transactions/transactions.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { BudgetsModule } from './budgets/budgets.module.js';
import { RecurringModule } from './recurring/recurring.module.js';
import { InvestmentsModule } from './investments/investments.module.js';
import { GoalsModule } from './goals/goals.module.js';
import { CurrenciesModule } from './currencies/currencies.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { OnboardingModule } from './onboarding/onboarding.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    AccountsModule,
    CategoriesModule,
    TransactionsModule,
    ReportsModule,
    BudgetsModule,
    RecurringModule,
    InvestmentsModule,
    GoalsModule,
    CurrenciesModule,
    SubscriptionsModule,
    AttachmentsModule,
    OnboardingModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
