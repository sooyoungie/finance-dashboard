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
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string | null;
  baseCurrency: string;
  timezone: string;
}

const REFRESH_COOKIE = 'refresh_token';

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
  }): PublicUser {
    return {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      baseCurrency: u.baseCurrency,
      timezone: u.timezone,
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
    res.cookie(REFRESH_COOKIE, raw, {
      httpOnly: true,
      secure: this.config.get<string>('COOKIE_SECURE') === 'true',
      sameSite: (this.config.get<string>('COOKIE_SAMESITE') as
        | 'lax'
        | 'strict'
        | 'none') ?? 'lax',
      path: '/',
      expires: expiresAt,
    });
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
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    return this.toPublicUser(user);
  }
}
