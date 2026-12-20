import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateOnboardingDto {
  @ApiPropertyOptional({ description: 'The welcome or checklist dismissal' })
  @IsOptional()
  @IsBoolean()
  dismissed?: boolean;

  @ApiPropertyOptional({ enum: ['spend', 'save', 'bills'], nullable: true })
  @IsOptional()
  @IsIn(['spend', 'save', 'bills', null])
  goal?: 'spend' | 'save' | 'bills' | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  hintsSeen?: string[];
}
