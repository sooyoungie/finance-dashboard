import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import { QueryReportDto } from './dto/query-report.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() query: QueryReportDto) {
    return this.reports.summary(user.id, query);
  }

  @Get('by-category')
  byCategory(@CurrentUser() user: AuthUser, @Query() query: QueryReportDto) {
    return this.reports.byCategory(user.id, query);
  }

  @Get('cashflow')
  cashflow(@CurrentUser() user: AuthUser, @Query('months') months?: string) {
    const parsed = Number(months);
    const value = Number.isInteger(parsed) && parsed >= 1 && parsed <= 24 ? parsed : 6;
    return this.reports.cashflow(user.id, value);
  }

  @Get('insights')
  insights(@CurrentUser() user: AuthUser) {
    return this.reports.insights(user.id);
  }

  @Get('forecast')
  forecast(@CurrentUser() user: AuthUser, @Query('months') months?: string) {
    const parsed = Number(months);
    const value = Number.isInteger(parsed) && parsed >= 1 && parsed <= 24 ? parsed : 6;
    return this.reports.forecast(user.id, value);
  }
}
