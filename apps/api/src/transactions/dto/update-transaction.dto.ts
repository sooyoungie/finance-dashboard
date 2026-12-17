import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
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
import { TransactionType } from '../../generated/prisma/enums.js';

const MAX_MINOR = 1_000_000_000_000_000;

/**
 * Every field is optional; only what is sent gets changed.
 *
 * The rules are written out instead of using `PartialType(CreateTransactionDto)`.
 * `PartialType` copies the validation rules of the parent class when the class is
 * first evaluated, and it finds them through a shared metadata store. The
 * production build bundles a second copy of that store, so the copy step found
 * nothing and the DTO ended up with no rules at all. `whitelist` then stripped
 * every field and `forbidNonWhitelisted` rejected the request with
 * "property type should not exist", which is why no edit would save.
 */
export class UpdateTransactionDto {
  @ApiPropertyOptional({ enum: TransactionType })
  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ description: 'Required only for transfers' })
  @IsOptional()
  @IsUUID()
  toAccountId?: string;

  @ApiPropertyOptional({ description: 'Required for income/expense' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: 25000, description: 'Positive amount in minor units' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_MINOR)
  amountMinor?: number;

  @ApiPropertyOptional({ example: '2026-12-13' })
  @IsOptional()
  @IsDateString()
  occurredOn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 280)
  note?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];
}
