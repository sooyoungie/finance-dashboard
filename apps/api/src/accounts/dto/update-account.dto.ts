import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { AccountType } from '../../generated/prisma/enums.js';

const MAX_MINOR = 1_000_000_000_000_000;

/**
 * Every field is optional. The rules are written out instead of inherited with
 * `PartialType`, which loses them in the production bundle; see the note in
 * `transactions/dto/update-transaction.dto.ts`.
 */
export class UpdateAccountDto {
  @ApiPropertyOptional({ example: 'BCA' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @ApiPropertyOptional({ enum: AccountType })
  @IsOptional()
  @IsEnum(AccountType)
  type?: AccountType;

  @ApiPropertyOptional({ example: 'bca' })
  @IsOptional()
  @IsString()
  @Length(1, 40)
  logoKey?: string;

  @ApiPropertyOptional({ example: 'IDR' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional({ description: 'Opening balance in minor units' })
  @IsOptional()
  @IsInt()
  @Min(-MAX_MINOR)
  @Max(MAX_MINOR)
  openingBalanceMinor?: number;
}
