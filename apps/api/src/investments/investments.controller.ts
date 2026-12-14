import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/decorators/current-user.decorator.js';
import {
  CreateAssetDto,
  CreateAssetPriceDto,
  CreateInvestmentTxDto,
  UpdateAssetDto,
} from './dto/investment.dto.js';
import { InvestmentsService } from './investments.service.js';

@ApiTags('investments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('investments')
export class InvestmentsController {
  constructor(private readonly investments: InvestmentsService) {}

  @Get('portfolio')
  portfolio(@CurrentUser() user: AuthUser) {
    return this.investments.portfolio(user.id);
  }

  @Post('assets')
  createAsset(@CurrentUser() user: AuthUser, @Body() dto: CreateAssetDto) {
    return this.investments.createAsset(user.id, dto);
  }

  @Patch('assets/:id')
  updateAsset(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetDto,
  ) {
    return this.investments.updateAsset(user.id, id, dto);
  }

  @Delete('assets/:id')
  @HttpCode(204)
  removeAsset(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.investments.removeAsset(user.id, id);
  }

  @Post('assets/:id/prices')
  addPrice(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAssetPriceDto,
  ) {
    return this.investments.addPrice(user.id, id, dto);
  }

  @Get('transactions')
  listTransactions(
    @CurrentUser() user: AuthUser,
    @Query('assetId') assetId?: string,
  ) {
    return this.investments.listTransactions(user.id, assetId);
  }

  @Post('transactions')
  createTransaction(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInvestmentTxDto,
  ) {
    return this.investments.createTransaction(user.id, dto);
  }
}
