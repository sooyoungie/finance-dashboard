import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateAssetDto,
  CreateAssetPriceDto,
  CreateInvestmentTxDto,
  UpdateAssetDto,
} from './dto/investment.dto.js';

export interface HoldingView {
  id: string;
  type: string;
  name: string;
  tickerOrCode: string | null;
  currency: string;
  latestPriceMinor: bigint;
  pricedOn: string | null;
  units: number;
  averageCostMinor: number;
  costBasisMinor: bigint;
  marketValueMinor: bigint;
  gainMinor: bigint;
  gainPct: number | null;
  transactions: number;
}

export interface PortfolioView {
  totalCostMinor: bigint;
  totalValueMinor: bigint;
  totalGainMinor: bigint;
  totalGainPct: number | null;
  allocation: { type: string; valueMinor: bigint }[];
  holdings: HoldingView[];
}

@Injectable()
export class InvestmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async portfolio(userId: string): Promise<PortfolioView> {
    const assets = await this.prisma.asset.findMany({
      where: { userId },
      include: {
        prices: { orderBy: { pricedOn: 'desc' }, take: 1 },
        transactions: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const holdings: HoldingView[] = assets.map((asset) => {
      let buyUnits = 0;
      let buyCost = 0;
      let sellUnits = 0;

      for (const tx of asset.transactions) {
        const units = Number(tx.units);
        const amount = Number(tx.amountMinor) + Number(tx.feeMinor);
        if (tx.type === 'buy') {
          buyUnits += units;
          buyCost += amount;
        } else if (tx.type === 'sell') {
          sellUnits += units;
        }
      }

      const units = Math.max(0, buyUnits - sellUnits);
      const averageCost = buyUnits > 0 ? buyCost / buyUnits : 0;
      const costBasis = Math.round(averageCost * units);
      const latest = asset.prices[0];
      const price = latest ? Number(latest.priceMinor) : 0;
      const marketValue = Math.round(units * price);
      const gain = marketValue - costBasis;

      return {
        id: asset.id,
        type: asset.type,
        name: asset.name,
        tickerOrCode: asset.tickerOrCode,
        currency: asset.currency,
        latestPriceMinor: latest?.priceMinor ?? 0n,
        pricedOn: latest ? latest.pricedOn.toISOString().slice(0, 10) : null,
        units: Math.round(units * 1e6) / 1e6,
        averageCostMinor: Math.round(averageCost),
        costBasisMinor: BigInt(costBasis),
        marketValueMinor: BigInt(marketValue),
        gainMinor: BigInt(gain),
        gainPct: costBasis > 0 ? Math.round((gain / costBasis) * 1000) / 10 : null,
        transactions: asset.transactions.length,
      };
    });

    const totalCost = holdings.reduce((s, h) => s + h.costBasisMinor, 0n);
    const totalValue = holdings.reduce((s, h) => s + h.marketValueMinor, 0n);
    const totalGain = totalValue - totalCost;

    const byType = new Map<string, bigint>();
    for (const h of holdings) {
      byType.set(h.type, (byType.get(h.type) ?? 0n) + h.marketValueMinor);
    }

    return {
      totalCostMinor: totalCost,
      totalValueMinor: totalValue,
      totalGainMinor: totalGain,
      totalGainPct:
        totalCost > 0n
          ? Math.round((Number(totalGain) / Number(totalCost)) * 1000) / 10
          : null,
      allocation: [...byType].map(([type, valueMinor]) => ({ type, valueMinor })),
      holdings,
    };
  }

  async createAsset(userId: string, dto: CreateAssetDto) {
    return this.prisma.asset.create({
      data: {
        userId,
        type: dto.type,
        name: dto.name,
        tickerOrCode: dto.tickerOrCode ?? null,
        currency: dto.currency ?? 'IDR',
      },
    });
  }

  async findAsset(userId: string, id: string) {
    const asset = await this.prisma.asset.findFirst({ where: { id, userId } });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }
    return asset;
  }

  async updateAsset(userId: string, id: string, dto: UpdateAssetDto) {
    await this.findAsset(userId, id);
    return this.prisma.asset.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.tickerOrCode !== undefined
          ? { tickerOrCode: dto.tickerOrCode }
          : {}),
      },
    });
  }

  async removeAsset(userId: string, id: string): Promise<void> {
    await this.findAsset(userId, id);
    await this.prisma.asset.delete({ where: { id } });
  }

  async addPrice(userId: string, assetId: string, dto: CreateAssetPriceDto) {
    await this.findAsset(userId, assetId);
    const pricedOn = new Date(dto.pricedOn);
    const existing = await this.prisma.assetPrice.findFirst({
      where: { assetId, pricedOn },
    });
    if (existing) {
      return this.prisma.assetPrice.update({
        where: { id: existing.id },
        data: { priceMinor: BigInt(dto.priceMinor), source: 'manual' },
      });
    }
    return this.prisma.assetPrice.create({
      data: {
        assetId,
        priceMinor: BigInt(dto.priceMinor),
        pricedOn,
        source: 'manual',
      },
    });
  }

  listTransactions(userId: string, assetId?: string) {
    return this.prisma.investmentTransaction.findMany({
      where: { userId, ...(assetId ? { assetId } : {}) },
      include: { asset: { select: { id: true, name: true, type: true } } },
      orderBy: [{ occurredOn: 'desc' }, { id: 'desc' }],
    });
  }

  async createTransaction(userId: string, dto: CreateInvestmentTxDto) {
    await this.findAsset(userId, dto.assetId);

    if (dto.fundingAccountId) {
      const account = await this.prisma.account.findFirst({
        where: { id: dto.fundingAccountId, userId, deletedAt: null },
      });
      if (!account) {
        throw new BadRequestException('Funding account not found');
      }
    }

    if ((dto.type === 'buy' || dto.type === 'sell') && dto.units <= 0) {
      throw new BadRequestException('units must be greater than 0');
    }

    const amountMinor =
      dto.amountMinor ?? Math.round(dto.units * dto.pricePerUnit);

    return this.prisma.investmentTransaction.create({
      data: {
        userId,
        assetId: dto.assetId,
        type: dto.type,
        units: dto.units,
        pricePerUnit: dto.pricePerUnit,
        amountMinor: BigInt(amountMinor),
        feeMinor: BigInt(dto.feeMinor ?? 0),
        occurredOn: new Date(dto.occurredOn),
        fundingAccountId: dto.fundingAccountId ?? null,
      },
    });
  }
}
