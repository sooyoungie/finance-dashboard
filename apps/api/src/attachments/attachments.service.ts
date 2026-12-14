import {
  BadRequestException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export interface AttachmentView {
  id: string;
  transactionId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

const include = {
  id: true,
  transactionId: true,
  filename: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
} satisfies Prisma.AttachmentSelect;

@Injectable()
export class AttachmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    file: Express.Multer.File,
    transactionId: string,
  ): Promise<AttachmentView> {
    if (!file) {
      throw new BadRequestException('Attach a file under "file".');
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new PayloadTooLargeException('Files may be at most 5 MB.');
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException('Only PNG, JPEG, WebP, GIF, or PDF files are allowed.');
    }

    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!tx) {
      throw new NotFoundException('Transaction not found.');
    }

    const created = await this.prisma.attachment.create({
      data: {
        userId,
        transactionId,
        filename: file.originalname.slice(0, 200) || 'receipt',
        mimeType: file.mimetype,
        sizeBytes: file.size,
        data: new Uint8Array(file.buffer),
      },
    });
    return this.toView(created);
  }

  async list(userId: string, transactionId?: string): Promise<AttachmentView[]> {
    const rows = await this.prisma.attachment.findMany({
      where: { userId, ...(transactionId ? { transactionId } : {}) },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        transactionId: true,
        filename: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
      take: 200,
    });
    return rows.map((row) => this.toView(row));
  }

  async download(userId: string, id: string) {
    const row = await this.prisma.attachment.findFirst({
      where: { id, userId },
    });
    if (!row) {
      throw new NotFoundException('Attachment not found.');
    }
    return row;
  }

  async remove(userId: string, id: string): Promise<void> {
    const row = await this.prisma.attachment.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!row) {
      throw new NotFoundException('Attachment not found.');
    }
    await this.prisma.attachment.delete({ where: { id: row.id } });
  }

  private toView(
    row: Prisma.AttachmentGetPayload<{ select: typeof include }>,
  ): AttachmentView {
    return {
      id: row.id,
      transactionId: row.transactionId,
      filename: row.filename,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt,
    };
  }
}
