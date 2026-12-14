import { Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RecurringService } from './recurring.service.js';

/**
 * Vercel Cron entry point. Lives outside the JWT-protected controller on
 * purpose; it is protected by CRON_SECRET and fails closed without one.
 */
@Controller('recurring')
export class RecurringCronController {
  constructor(private readonly recurring: RecurringService) {}

  @Post('cron/run')
  @HttpCode(200)
  cronRun(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const secret = process.env.CRON_SECRET;
    const provided =
      req.header('authorization')?.replace(/^Bearer\s+/i, '') ??
      req.header('x-cron-secret');
    if (!secret) {
      // Fail closed: never let an unprotected endpoint run every user's rules.
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (provided !== secret) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    return this.recurring.runDue();
  }
}
