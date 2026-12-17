import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsHexColor,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { CategoryType } from '../../generated/prisma/enums.js';

/**
 * Every field is optional. The rules are written out instead of inherited with
 * `PartialType`, which loses them in the production bundle; see the note in
 * `transactions/dto/update-transaction.dto.ts`.
 */
export class UpdateCategoryDto {
  @ApiPropertyOptional({ example: 'Food' })
  @IsOptional()
  @IsString()
  @Length(1, 60)
  name?: string;

  @ApiPropertyOptional({ enum: CategoryType })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType;

  @ApiPropertyOptional({ example: 'restaurant' })
  @IsOptional()
  @IsString()
  @Length(1, 40)
  icon?: string;

  @ApiPropertyOptional({ example: '#e91e63' })
  @IsOptional()
  @IsHexColor()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string;
}
