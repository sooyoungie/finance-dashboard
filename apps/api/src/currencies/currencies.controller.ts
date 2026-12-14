import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import { CurrenciesService } from './currencies.service.js';
import { ConvertDto, UpsertRateDto } from './dto/currency.dto.js';

@ApiTags('currencies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('currencies')
export class CurrenciesController {
  constructor(private readonly currencies: CurrenciesService) {}

  @Get('rates')
  rates(@CurrentUser() user: AuthUser) {
    return this.currencies.rates(user.id);
  }

  @Post('rates')
  upsert(@CurrentUser() user: AuthUser, @Body() dto: UpsertRateDto) {
    return this.currencies.upsertRate(user.id, dto);
  }

  @Post('sync')
  sync(@CurrentUser() user: AuthUser) {
    return this.currencies.sync(user.id);
  }

  @Post('convert')
  convert(@CurrentUser() user: AuthUser, @Body() dto: ConvertDto) {
    return this.currencies.convert(user.id, dto.amount, dto.from, dto.to);
  }
}
