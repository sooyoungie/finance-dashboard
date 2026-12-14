import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { Frequency, TransactionType } from '../../generated/prisma/enums.js';

const MAX_MINOR = 1_000_000_000_000_000;

export class CreateRecurringRuleDto {
  @ApiProperty({ enum: TransactionType })
  @IsEnum(TransactionType)
  templateType!: TransactionType;

  @ApiProperty()
  @IsUUID()
  templateAccountId!: string;

  @ApiPropertyOptional({ description: 'Required only for transfer rules' })
  @IsOptional()
  @IsUUID()
  templateToAccountId?: string;

  @ApiPropertyOptional({ description: 'Required for income/expense rules' })
  @IsOptional()
  @IsUUID()
  templateCategoryId?: string;

  @ApiProperty({ example: 25000 })
  @IsInt()
  @Min(1)
  @Max(MAX_MINOR)
  templateAmountMinor!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 280)
  templateNote?: string;

  @ApiProperty({ enum: Frequency, example: Frequency.monthly })
  @IsEnum(Frequency)
  frequency!: Frequency;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  interval?: number;

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class UpdateRecurringRuleDto {
  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @IsEnum(TransactionType)
  templateType?: TransactionType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateAccountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateToAccountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateCategoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_MINOR)
  templateAmountMinor?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 280)
  templateNote?: string;

  @ApiPropertyOptional({ enum: Frequency })
  @IsOptional()
  @IsEnum(Frequency)
  frequency?: Frequency;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  interval?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
