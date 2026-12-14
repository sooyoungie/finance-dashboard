import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RecurringCronController } from './recurring-cron.controller.js';
import { RecurringController } from './recurring.controller.js';
import { RecurringService } from './recurring.service.js';

@Module({
  imports: [AuthModule],
  controllers: [RecurringController, RecurringCronController],
  providers: [RecurringService],
  exports: [RecurringService],
})
export class RecurringModule {}
