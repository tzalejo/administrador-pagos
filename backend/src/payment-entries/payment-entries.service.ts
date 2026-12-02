import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentEntry } from './payment-entry.entity';
import { PaymentPeriod } from '../periods/payment-period.entity';
import { CategoriesService } from '../categories/categories.service';
import type { CreateEntryDto } from './dto/create-entry.dto';
import type { UpdateEntryDto } from './dto/update-entry.dto';
import type { User } from '../users/user.entity';

@Injectable()
export class PaymentEntriesService {
  constructor(
    @InjectRepository(PaymentEntry)
    private readonly repo: Repository<PaymentEntry>,
    @InjectRepository(PaymentPeriod)
    private readonly periodRepo: Repository<PaymentPeriod>,
    private readonly categoriesService: CategoriesService,
  ) {}

  findByPeriod(periodId: number): Promise<PaymentEntry[]> {
    return this.repo.find({
      where: { period: { id: periodId } },
      order: { sortOrder: 'ASC' },
    });
  }

  async create(periodId: number, dto: CreateEntryDto, user: User): Promise<PaymentEntry> {
    const period = await this.periodRepo.findOne({ where: { id: periodId, user: { id: user.id } } });
    if (!period) throw new NotFoundException('Período no encontrado');

    const { categoryId, serviceTemplateId, ...rest } = dto;
    const category = categoryId ? await this.categoriesService.findOne(categoryId) : null;
    const entry = this.repo.create({
      ...rest,
      category,
      serviceTemplate: { id: serviceTemplateId } as any,
      period: { id: periodId } as any,
    });
    return this.repo.save(entry);
  }

  async update(id: number, dto: UpdateEntryDto, user: User): Promise<PaymentEntry> {
    const entry = await this.findOwned(id, user);

    const { categoryId, ...rest } = dto;
    Object.assign(entry, rest);

    if (categoryId !== undefined) {
      entry.category = categoryId ? await this.categoriesService.findOne(categoryId) : null;
    }

    return this.repo.save(entry);
  }

  async remove(id: number, user: User): Promise<void> {
    const entry = await this.findOwned(id, user);
    await this.repo.remove(entry);
  }

  /** Foreign and nonexistent entries are indistinguishable to the caller. */
  private async findOwned(id: number, user: User): Promise<PaymentEntry> {
    const entry = await this.repo.findOne({ where: { id, period: { user: { id: user.id } } } });
    if (!entry) throw new NotFoundException('Entrada no encontrada');
    return entry;
  }
}
