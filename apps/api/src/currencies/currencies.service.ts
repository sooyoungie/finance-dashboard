import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpsertRateDto } from './dto/currency.dto.js';

/** Minor-unit exponent per ISO currency; 0 means the currency has no decimals. */
const ZERO_DECIMAL = new Set(['IDR', 'JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'XOF']);
const THREE_DECIMAL = new Set(['BHD', 'KWD', 'OMR', 'TND']);

/** Currencies offered in the live rate board. */
export const SYNC_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'SGD',
  'JPY',
  'AUD',
  'CAD',
  'CHF',
  'CNY',
  'HKD',
  'NZD',
  'THB',
  'MYR',
  'PHP',
  'VND',
  'KRW',
  'INR',
  'AED',
  'SAR',
  'TRY',
  'BRL',
  'MXN',
  'ZAR',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'ILS',
  'TWD',
] as const;

const FRANKFURTER_BASE = 'https://api.frankfurter.dev/v2';
const FRANKFURTER_TTL_MS = 60_000;

interface FrankfurterRate {
  date: string;
  base: string;
  quote: string;
  rate: number;
}

/**
 * Frankfurter quotes a currency pair as quote units per one base unit. The
 * ledger stores IDR per one major unit, so derive every rate from the single
 * USD→IDR quote to avoid compounding rounding.
 */
export function idrPerUnit(usdToIdr: number, usdToQuote: number): number {
  return usdToIdr / usdToQuote;
}

export function currencyExponent(currency: string): number {
  if (ZERO_DECIMAL.has(currency)) {
    return 0;
  }
  if (THREE_DECIMAL.has(currency)) {
    return 3;
  }
  return 2;
}

/**
 * Converts an amount in minor units between currencies whose rates are quoted
 * as IDR per one major unit. Pure so it can be unit-tested.
 */
export function convertMinor(
  amountMinor: number,
  from: string,
  to: string,
  fromRate: number,
  toRate: number,
): number {
  const fromMajor = amountMinor / 10 ** currencyExponent(from);
  const idrMajor = fromMajor * fromRate;
  const toMajor = idrMajor / toRate;
  return Math.round(toMajor * 10 ** currencyExponent(to));
}

export interface RateSyncResult {
  source: string;
  asOf: string;
  updated: number;
  currencies: string[];
}

@Injectable()
export class CurrenciesService {
  private cache: { at: number; payload: FrankfurterRate[] } | null = null;
  private inflight: Promise<FrankfurterRate[]> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns the latest rate for each currency the user has stored,
   * plus a synthetic IDR (always 1:1).
   */
  async rates(userId: string) {
    const latest = await this.prisma.$queryRaw<{ currency: string; rate: string; as_of: Date }[]>`
      SELECT DISTINCT ON (currency)
             currency, rate, as_of
      FROM exchange_rates
      WHERE user_id = ${userId}::uuid
      ORDER BY currency, as_of DESC
    `;
    const result = [{ currency: 'IDR', rate: 1, asOf: new Date().toISOString().slice(0, 10) }];
    for (const r of latest) {
      result.push({
        currency: r.currency,
        rate: Number(r.rate),
        asOf: r.as_of.toISOString().slice(0, 10),
      });
    }
    return result;
  }

  /**
   * Pulls the latest reference rates from Frankfurter and stores them as IDR
   * per major unit. The upstream payload is cached briefly so several tabs or
   * users refreshing together do not hammer the public API.
   */
  async sync(userId: string): Promise<RateSyncResult> {
    const payload = await this.frankfurterRates();
    const usdToIdr = payload.find((r) => r.base === 'USD' && r.quote === 'IDR');
    if (!usdToIdr?.rate) {
      throw new ServiceUnavailableException(
        'Frankfurter did not return a USD to IDR reference rate.',
      );
    }

    const wanted = new Set<string>(SYNC_CURRENCIES);
    const byQuote = new Map(
      payload
        .filter((r) => r.base === 'USD' && wanted.has(r.quote))
        .map((r) => [r.quote, r]),
    );

    const rows = [...wanted].flatMap((currency) => {
      const quote = byQuote.get(currency);
      if (!quote) {
        return [];
      }
      const rate =
        currency === 'USD' ? usdToIdr.rate : idrPerUnit(usdToIdr.rate, quote.rate);
      if (!Number.isFinite(rate) || rate <= 0) {
        return [];
      }
      return [{ currency, rate, asOf: new Date(`${quote.date}T00:00:00.000Z`) }];
    });

    if (!rows.some((row) => row.currency === 'USD')) {
      rows.push({
        currency: 'USD',
        rate: usdToIdr.rate,
        asOf: new Date(`${usdToIdr.date}T00:00:00.000Z`),
      });
    }

    await this.prisma.$transaction(
      rows.map((row) =>
        this.prisma.exchangeRate.upsert({
          where: {
            userId_currency_asOf: {
              userId,
              currency: row.currency,
              asOf: row.asOf,
            },
          },
          create: {
            userId,
            currency: row.currency,
            rate: row.rate,
            asOf: row.asOf,
          },
          update: { rate: row.rate },
        }),
      ),
      { timeout: 20_000 },
    );

    const latest = rows.reduce(
      (max, row) => (row.asOf > max ? row.asOf : max),
      rows[0]?.asOf ?? new Date(),
    );

    return {
      source: 'Frankfurter',
      asOf: latest.toISOString().slice(0, 10),
      updated: rows.length,
      currencies: rows.map((row) => row.currency).sort(),
    };
  }

  private async frankfurterRates(): Promise<FrankfurterRate[]> {
    if (this.cache && Date.now() - this.cache.at < FRANKFURTER_TTL_MS) {
      return this.cache.payload;
    }
    this.inflight ??= this.downloadFrankfurter().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async downloadFrankfurter(): Promise<FrankfurterRate[]> {
    let response: Response;
    try {
      response = await fetch(`${FRANKFURTER_BASE}/rates?base=USD`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Live rates are unavailable right now. Stored rates still work.',
      );
    }
    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Frankfurter returned HTTP ${response.status}. Stored rates still work.`,
      );
    }
    const payload = (await response.json()) as FrankfurterRate[];
    if (!Array.isArray(payload) || payload.length === 0) {
      throw new ServiceUnavailableException('Frankfurter returned an empty rate set.');
    }
    this.cache = { at: Date.now(), payload };
    return payload;
  }

  async upsertRate(userId: string, dto: UpsertRateDto) {
    if (dto.currency === 'IDR') {
      throw new BadRequestException('Cannot store a rate for IDR');
    }
    const asOf = new Date(dto.date);
    const existing = await this.prisma.exchangeRate.findFirst({
      where: { userId, currency: dto.currency, asOf },
    });
    if (existing) {
      return this.prisma.exchangeRate.update({
        where: { id: existing.id },
        data: { rate: dto.rate },
      });
    }
    return this.prisma.exchangeRate.create({
      data: {
        userId,
        currency: dto.currency,
        rate: dto.rate,
        asOf,
      },
    });
  }

  async convert(userId: string, amount: number, from: string, to: string) {
    if (from === to) {
      return { amount, from, to, convertedAmount: amount };
    }
    const rates = await this.rates(userId);
    const rateMap = new Map(rates.map((r) => [r.currency, r.rate as number]));
    const fromRate = rateMap.get(from);
    const toRate = rateMap.get(to);
    if (!fromRate) {
      throw new BadRequestException(`No rate stored for ${from}`);
    }
    if (!toRate) {
      throw new BadRequestException(`No rate stored for ${to}`);
    }
    const convertedAmount = convertMinor(amount, from, to, fromRate, toRate);
    return { amount, from, to, convertedAmount };
  }
}