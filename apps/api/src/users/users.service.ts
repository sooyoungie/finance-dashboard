import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

export interface UserSettings {
  id: string;
  email: string;
  displayName: string | null;
  theme: string;
}

/**
 * The signed-in user's own profile and appearance. The web settings page
 * reads this once and writes single fields; unknown theme keys fall back to
 * light so an old client cannot skin itself into a broken palette.
 */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<UserSettings> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, displayName: true, theme: true },
    });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    return { ...user, theme: user.theme === 'dark' ? 'dark' : 'light' };
  }

  async update(userId: string, dto: UpdateUserDto): Promise<UserSettings> {
    const data: { displayName?: string | null; theme?: string } = {};
    if (dto.displayName !== undefined) {
      const name = dto.displayName.trim();
      data.displayName = name === '' ? null : name;
    }
    if (dto.theme !== undefined) {
      data.theme = dto.theme;
    }
    if (Object.keys(data).length === 0) {
      return this.get(userId);
    }
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data,
        select: { id: true },
      });
    } catch {
      throw new NotFoundException('User not found.');
    }
    return this.get(userId);
  }
}
