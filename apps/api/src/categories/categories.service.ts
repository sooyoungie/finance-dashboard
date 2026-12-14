import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CategoryType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string, type?: CategoryType) {
    const where: Prisma.CategoryWhereInput = { userId };
    if (type) {
      where.type = type;
    }
    return this.prisma.category.findMany({
      where,
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  async findOne(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: { id, userId },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  async create(userId: string, dto: CreateCategoryDto) {
    if (dto.parentId) {
      await this.findOne(userId, dto.parentId);
    }
    try {
      return await this.prisma.category.create({
        data: {
          userId,
          name: dto.name,
          type: dto.type,
          ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
          ...(dto.color !== undefined ? { color: dto.color } : {}),
          ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        },
      });
    } catch {
      throw new ConflictException('A category with that name already exists');
    }
  }

  async update(userId: string, id: string, dto: UpdateCategoryDto) {
    await this.findOne(userId, id);
    if (dto.parentId) {
      if (dto.parentId === id) {
        throw new ConflictException('A category cannot be its own parent');
      }
      await this.findOne(userId, dto.parentId);
    }
    return this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
      },
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    const [txCount, budgetCount] = await Promise.all([
      this.prisma.transaction.count({
        where: { categoryId: id, deletedAt: null },
      }),
      this.prisma.budget.count({ where: { categoryId: id } }),
    ]);
    if (txCount > 0 || budgetCount > 0) {
      throw new ConflictException(
        'Category is in use by transactions or budgets',
      );
    }
    await this.prisma.category.delete({ where: { id } });
  }
}
