import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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

export class CreateAccountDto {
  @ApiProperty({ example: 'BCA' })
  @IsString()
  @Length(1, 80)
  name!: string;

  @ApiProperty({ enum: AccountType, example: AccountType.bank })
  @IsEnum(AccountType)
  type!: AccountType;

  @ApiPropertyOptional({ example: 'bca', description: 'Brand key from the bundled logo catalog' })
  @IsOptional()
  @IsString()
  @Length(1, 40)
  logoKey?: string;

  @ApiPropertyOptional({ default: 'IDR', example: 'IDR' })
  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @ApiPropertyOptional({ default: 0, description: 'Opening balance in minor units' })
  @IsOptional()
  @IsInt()
  @Min(-MAX_MINOR)
  @Max(MAX_MINOR)
  openingBalanceMinor?: number;
}
