import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsString, Length, Max, Min } from 'class-validator';

export class UpsertRateDto {
  @ApiProperty({ example: 'USD' })
  @IsString()
  @Length(3, 3)
  currency!: string;

  @ApiProperty({ example: 16500.5 })
  @IsNumber()
  @Min(0.0000000001)
  @Max(999_999_999_999)
  rate!: number;

  @ApiProperty({ example: '2026-12-13' })
  @IsString()
  date!: string;
}

export class ConvertDto {
  @ApiProperty({ example: 100000 })
  @IsInt()
  @Min(0)
  amount!: number;

  @ApiProperty({ example: 'USD' })
  @IsString()
  @Length(3, 3)
  from!: string;

  @ApiProperty({ example: 'IDR' })
  @IsString()
  @Length(3, 3)
  to!: string;
}