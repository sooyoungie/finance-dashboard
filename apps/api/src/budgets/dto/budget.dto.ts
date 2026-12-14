import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

const MAX_MINOR = 1_000_000_000_000_000;

export class CreateBudgetDto {
  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ example: '2026-12' })
  @IsDateString()
  month!: string;

  @ApiProperty({ description: 'Monthly limit in minor units' })
  @IsInt()
  @Min(1)
  @Max(MAX_MINOR)
  limitMinor!: number;
}

export class UpdateBudgetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @IsDateString()
  month?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_MINOR)
  limitMinor?: number;
}
