import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { JwtSignOptions } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { AvatarService } from '../users/avatar.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string | null;
  baseCurrency: string;
  timezone: string;
  /** Cache-busted avatar URL, or null when the initial shows instead. */
  avatarUrl: string | null;
}

const REFRESH_COOKIE = 'refresh_token';

/**
 * Cookie attributes for the refresh token.
 *
 * The web app and the API sit on two different `vercel.app` hosts, which a
 * browser treats as separate sites. A `SameSite=Lax` cookie is only sent on
 * same-site requests, so on a hard reload `/auth/refresh` arrived without the
 * cookie and answered "Missing refresh token", which logged the user out on
 * every reload. Production therefore defaults to `SameSite=None; Secure`, and
 * cookies are only sent without `Secure` for local http development.
 */
export function refreshCookieOptions(
  config: ConfigService,
  expires?: Date,
): {
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax' | 'strict' | 'none';
  path: string;
  expires?: Date;
} {
  const isProduction = config.get<string>('NODE_ENV') === 'production';
  const secureSetting = config.get<string>('COOKIE_SECURE');
  const sameSiteSetting = config.get<string>('COOKIE_SAMESITE');

  const secure =
    secureSetting === 'true' || (secureSetting === undefined && isProduction);
  const sameSite = (sameSiteSetting as 'lax' | 'strict' | 'none' | undefined)
    ?? (isProduction ? 'none' : 'lax');

  // A browser silently drops `SameSite=None` without `Secure`, so keep the two
  // settings consistent instead of sending a cookie that never persists.
  return {
    httpOnly: true,
    secure: sameSite === 'none' ? true : secure,
    sameSite,
    path: '/',
    ...(expires ? { expires } : {}),
  };
}

export const DEFAULT_CATEGORIES: {
  name: string;
  type: 'income' | 'expense';
}[] = [
  { name: 'Salary', type: 'income' },
  { name: 'Other income', type: 'income' },
  { name: 'Food', type: 'expense' },
  { name: 'Transport', type: 'expense' },
  { name: 'Housing', type: 'expense' },
  { name: 'Utilities', type: 'expense' },
  { name: 'Shopping', type: 'expense' },
  { name: 'Health', type: 'expense' },
  { name: 'Entertainment', type: 'expense' },
  { name: 'Other expense', type: 'expense' },
];

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private toPublicUser(u: {
    id: string;
    email: string;
    displayName: string | null;
    baseCurrency: string;
    timezone: string;
    avatarUpdatedAt: Date | null;
  }): PublicUser {
    return {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      baseCurrency: u.baseCurrency,
      timezone: u.timezone,
      avatarUrl: AvatarService.url(u.avatarUpdatedAt),
    };
  }

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private async issueAccessToken(user: {
    id: string;
    email: string;
  }): Promise<string> {
    const ttl = this.config.get<string>('JWT_ACCESS_TTL', '15m');
    return this.jwt.signAsync(
      { sub: user.id, email: user.email },
      {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: ttl as JwtSignOptions['expiresIn'],
      },
    );
  }

  /** Creates a refresh token row and sets the httpOnly cookie. */
  private async issueRefreshToken(
    userId: string,
    res: Response,
  ): Promise<void> {
    const raw = randomBytes(48).toString('base64url');
    const ttlDays = 7;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(raw),
        expiresAt,
      },
    });
    res.cookie(REFRESH_COOKIE, raw, refreshCookieOptions(this.config, expiresAt));
  }

  async register(
    dto: RegisterDto,
    res: Response,
  ): Promise<{ accessToken: string; user: PublicUser }> {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }
    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName: dto.displayName ?? null,
        categories: {
          create: DEFAULT_CATEGORIES.map((c) => ({
            name: c.name,
            type: c.type,
            isDefault: true,
          })),
        },
      },
    });
    const accessToken = await this.issueAccessToken(user);
    await this.issueRefreshToken(user.id, res);
    return { accessToken, user: this.toPublicUser(user) };
  }

  async login(
    dto: LoginDto,
    res: Response,
  ): Promise<{ accessToken: string; user: PublicUser }> {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const accessToken = await this.issueAccessToken(user);
    await this.issueRefreshToken(user.id, res);
    return { accessToken, user: this.toPublicUser(user) };
  }

  /** Rotates the refresh token: validates, revokes the old one, issues a new one. */
  async refresh(
    rawToken: string | undefined,
    res: Response,
  ): Promise<{ accessToken: string }> {
    if (!rawToken) {
      throw new UnauthorizedException('Missing refresh token');
    }
    const tokenHash = this.hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findFirst({
      where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true },
    });
    if (!stored) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    // rotation: revoke the used token
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    const accessToken = await this.issueAccessToken(stored.user);
    await this.issueRefreshToken(stored.user.id, res);
    return { accessToken };
  }

  async logout(rawToken: string | undefined, res: Response): Promise<void> {
    if (rawToken) {
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash: this.hashToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions(this.config));
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    return this.toPublicUser(user);
  }
}
