import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class ImportTransactionsDto {
  @ApiProperty({
    description:
      'CSV text with header: date,type,amount_minor,account,category,to_account,note',
    example:
      'date,type,amount_minor,account,category,to_account,note\n2026-12-01,expense,25000,BCA,Food,,Lunch',
  })
  @IsString()
  @MaxLength(2_000_000)
  csv!: string;
}
