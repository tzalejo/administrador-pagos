import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, QueryFailedError, Repository } from 'typeorm';
import { CryptoOperation } from './crypto-operation.entity';
import { normalizeOperation, trimDecimal, validateOperation } from './domain/operation-rules';
import type { CreateOperationDto } from './dto/create-operation.dto';
import type { ListOperationsDto } from './dto/list-operations.dto';
import type { User } from '../users/user.entity';

const PG_UNIQUE_VIOLATION = '23505';

export type OperationView = Omit<CryptoOperation, 'user'>;

@Injectable()
export class CryptoService {
  constructor(
    @InjectRepository(CryptoOperation)
    private readonly repo: Repository<CryptoOperation>,
  ) {}

  async create(dto: CreateOperationDto, user: User): Promise<OperationView> {
    const input = normalizeOperation(dto);
    const errors = validateOperation(input);
    if (errors.length) throw new BadRequestException(errors);

    const operation = this.repo.create({
      ...input,
      // Presence is guaranteed by validateOperation.
      receivedAsset: input.receivedAsset!,
      receivedAmount: input.receivedAmount!,
      executedAt: new Date(input.executedAt!),
      source: 'MANUAL',
      user: { id: user.id },
    });

    try {
      return this.toView(await this.repo.save(operation));
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as any)?.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException('An operation with this order number already exists');
      }
      throw error;
    }
  }

  async findAll({ from, to }: ListOperationsDto, user: User): Promise<OperationView[]> {
    const executedAt =
      from && to
        ? Between(new Date(from), new Date(to))
        : from
          ? MoreThanOrEqual(new Date(from))
          : to
            ? LessThanOrEqual(new Date(to))
            : undefined;

    const operations = await this.repo.find({
      where: { user: { id: user.id }, ...(executedAt && { executedAt }) },
      order: { executedAt: 'DESC', id: 'DESC' },
    });
    return operations.map((operation) => this.toView(operation));
  }

  /** Never exposes the owner (it carries the password hash). */
  private toView({ user: _user, ...operation }: CryptoOperation): OperationView {
    const trim = (value: string | null) => (value === null ? null : trimDecimal(value));
    return {
      ...operation,
      givenAmount: trim(operation.givenAmount),
      receivedAmount: trimDecimal(operation.receivedAmount),
      feeAmount: trim(operation.feeAmount),
      costAmount: trim(operation.costAmount),
    };
  }
}
