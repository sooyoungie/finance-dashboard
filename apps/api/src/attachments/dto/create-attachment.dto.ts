import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class UploadAttachmentDto {
  @ApiProperty({ description: 'Transaction the receipt belongs to', format: 'uuid' })
  @IsUUID()
  transactionId!: string;
}
