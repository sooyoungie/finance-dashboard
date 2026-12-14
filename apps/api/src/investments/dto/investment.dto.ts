import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  AssetType,
  InvestmentTxType,
} from '../../generated/prisma/enums.js';

const MAX_MINOR = 1_000_000_000_000_000;

export class CreateAssetDto {
  @ApiProperty({ enum: AssetType })
  @IsEnum(AssetType)
  type!: AssetType;

  @ApiProperty({ example: 'Bank Central Asia' })
  @IsString()
  @Length(1, 100)
  name!: string;

  @ApiPropertyOptional({ example: 'BBCA' })
  @IsOptional()
  @IsString()
  @Length(1, 30)
  tickerOrCode?: string;

  @ApiPropertyOptional({ default: 'IDR' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;
}

export class UpdateAssetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 30)
  tickerOrCode?: string;
}

export class CreateAssetPriceDto {
  @ApiProperty({ example: 9200, description: 'Price per unit in minor units' })
  @IsInt()
  @Min(0)
  @Max(MAX_MINOR)
  priceMinor!: number;

  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  pricedOn!: string;
}

export class CreateInvestmentTxDto {
  @ApiProperty()
  @IsUUID()
  assetId!: string;

  @ApiProperty({ enum: InvestmentTxType })
  @IsEnum(InvestmentTxType)
  type!: InvestmentTxType;

  @ApiProperty({ example: 10.5, description: 'Units bought or sold' })
  @IsNumber()
  @Min(0)
  units!: number;

  @ApiProperty({ example: 9000, description: 'Price per unit in minor units' })
  @IsNumber()
  @Min(0)
  pricePerUnit!: number;

  @ApiPropertyOptional({ description: 'Defaults to units * pricePerUnit' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_MINOR)
  amountMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_MINOR)
  feeMinor?: number;

  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  occurredOn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  fundingAccountId?: string;
}
