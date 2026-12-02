import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, QueryFailedError, Repository } from 'typeorm';
import { CryptoOperation } from './crypto-operation.entity';
import { HOLDINGS_SQL, MONTHLY_TOTALS_SQL, toAssetQuantity, toMonthlyTotals } from './crypto-totals';
import type { AssetQuantity, MonthlyTotal, MonthlyTotalRow } from './crypto-totals';
import { normalizeOperation, trimDecimal, validateOperation } from './domain/operation-rules';
import type { OperationInput } from './domain/operation-rules';
import type { CreateOperationDto } from './dto/create-operation.dto';
import type { ListOperationsDto } from './dto/list-operations.dto';
import type { UpdateOperationDto } from './dto/update-operation.dto';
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
    const operation = this.repo.create({
      ...this.toColumns(dto),
      source: 'MANUAL',
      user: { id: user.id },
    });
    return this.persist(operation);
  }

  /** The create rules apply to the stored operation merged with the supplied changes. */
  async update(id: number, dto: UpdateOperationDto, user: User): Promise<OperationView> {
    const operation = await this.findEditable(id, user);
    const supplied = Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined));
    const columns = this.toColumns({
      ...operation,
      executedAt: operation.executedAt.toISOString(),
      ...supplied,
    });
    return this.persist(Object.assign(operation, columns));
  }

  async remove(id: number, user: User): Promise<void> {
    await this.findEditable(id, user);
    await this.repo.delete({ id, user: { id: user.id } });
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

  async holdings(user: User): Promise<AssetQuantity[]> {
    const rows: AssetQuantity[] = await this.repo.query(HOLDINGS_SQL, [user.id]);
    return rows.map(toAssetQuantity);
  }

  async monthlyTotals(year: number, user: User): Promise<MonthlyTotal[]> {
    const rows: MonthlyTotalRow[] = await this.repo.query(MONTHLY_TOTALS_SQL, [user.id, year]);
    return toMonthlyTotals(rows);
  }

  /** Other users' operations are indistinguishable from missing ones; imported ones are read-only. */
  private async findEditable(id: number, user: User): Promise<CryptoOperation> {
    const operation = await this.repo.findOne({ where: { id, user: { id: user.id } } });
    if (!operation) throw new NotFoundException('Operation not found');
    if (operation.source !== 'MANUAL') {
      throw new ForbiddenException('Only manual operations can be edited or deleted');
    }
    return operation;
  }

  /** Normalizes and validates; unknown keys of the input are dropped. */
  private toColumns(raw: OperationInput) {
    const input = normalizeOperation(raw);
    const errors = validateOperation(input);
    if (errors.length) throw new BadRequestException(errors);

    return {
      ...input,
      // Presence is guaranteed by validateOperation.
      receivedAsset: input.receivedAsset!,
      receivedAmount: input.receivedAmount!,
      executedAt: new Date(input.executedAt!),
    };
  }

  private async persist(operation: CryptoOperation): Promise<OperationView> {
    try {
      return this.toView(await this.repo.save(operation));
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as any)?.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException('An operation with this order number already exists');
      }
      throw error;
    }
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
