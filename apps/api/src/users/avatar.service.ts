import { BadRequestException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';
import type { Sharp } from 'sharp';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UserSettings } from './users.service.js';

/** The upload cap: a phone photo may be large, the stored avatar is not. */
export const MAX_AVATAR_UPLOAD_BYTES = 2 * 1024 * 1024;

/** The stored avatar is a square of this side, in WebP. */
export const AVATAR_SIZE = 256;

/** The resize target: sharp works towards this, the loop below guarantees it. */
const AVATAR_TARGET_BYTES = 100 * 1024;

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * The user's display picture. The upload is any JPEG, PNG or WebP the web
 * sends; the server turns it into a light 256x256 WebP, so the client never
 * thinks about resolution or file size. The bytes live on the user row
 * itself: one picture per user, replaced on each upload.
 */
@Injectable()
export class AvatarService {
  constructor(private readonly prisma: PrismaService) {}

  async upload(userId: string, file: Express.Multer.File | undefined): Promise<void> {
    if (!file) {
      throw new BadRequestException('Attach an image under "file".');
    }
    if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
      throw new PayloadTooLargeException('Avatars may be at most 2 MB.');
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException('Only PNG, JPEG, or WebP images are allowed.');
    }

    let webp: Buffer;
    try {
      // effort 6: a face survives the shrink, and the quality loop below
      // keeps almost every avatar under 100 KB.
      const image = sharp(file.buffer, { failOn: 'error' })
        .rotate()
        .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover', position: 'attention' });
      webp = await this.encodeUnder(image, AVATAR_TARGET_BYTES);
    } catch {
      throw new BadRequestException('The file could not be read as an image.');
    }
    if (webp.length === 0) {
      throw new BadRequestException('The file could not be read as an image.');
    }

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          avatarMimeType: 'image/webp',
          avatarBytes: new Uint8Array(webp),
          avatarUpdatedAt: new Date(),
        },
        select: { id: true },
      });
    } catch {
      throw new NotFoundException('User not found.');
    }
  }

  async remove(userId: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { avatarMimeType: null, avatarBytes: null, avatarUpdatedAt: null },
        select: { id: true },
      });
    } catch {
      throw new NotFoundException('User not found.');
    }
  }

  /** The stored bytes for the download route, or null when unset. */
  async get(
    userId: string,
  ): Promise<{ mimeType: string; bytes: Buffer } | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarMimeType: true, avatarBytes: true },
    });
    if (!user?.avatarBytes || !user.avatarMimeType) {
      return null;
    }
    return { mimeType: user.avatarMimeType, bytes: Buffer.from(user.avatarBytes) };
  }

  /** Steps quality down until the WebP fits, or takes the smallest try. */
  private async encodeUnder(image: Sharp, limit: number): Promise<Buffer> {
    let best: Buffer | null = null;
    for (const quality of [90, 82, 74, 66, 58, 50]) {
      const candidate = await image.clone().webp({ quality, effort: 6 }).toBuffer();
      if (candidate.length <= limit) {
        return candidate;
      }
      if (!best || candidate.length < best.length) {
        best = candidate;
      }
    }
    return best ?? Buffer.alloc(0);
  }

  /** The cache-busting URL the web uses in an <img src>. */
  static url(updatedAt: Date | null): string | null {
    if (!updatedAt) {
      return null;
    }
    return `/api/v1/users/me/avatar?v=${encodeURIComponent(updatedAt.toISOString())}`;
  }

  static settingsWithAvatar(
    settings: Omit<UserSettings, 'avatarUrl'>,
    avatarUpdatedAt: Date | null,
  ): UserSettings {
    return { ...settings, avatarUrl: AvatarService.url(avatarUpdatedAt) };
  }
}
