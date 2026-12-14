import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { GoalsController } from './goals.controller.js';
import { GoalsService } from './goals.service.js';

@Module({
  imports: [AuthModule, AccountsModule],
  controllers: [GoalsController],
  providers: [GoalsService],
})
export class GoalsModule {}
