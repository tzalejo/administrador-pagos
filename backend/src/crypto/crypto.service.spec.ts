import 'reflect-metadata';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { CryptoService } from './crypto.service';
import { CreateOperationDto } from './dto/create-operation.dto';
import { ListOperationsDto } from './dto/list-operations.dto';
import { UpdateOperationDto } from './dto/update-operation.dto';
import type { User } from '../users/user.entity';

const user = { id: 1, password: 'hash' } as User;

const dto: CreateOperationDto = {
  type: 'P2P_BUY',
  givenAsset: 'ARS',
  givenAmount: '150000',
  receivedAsset: 'usdt',
  receivedAmount: '100',
  externalId: 'order-1',
  executedAt: '2026-11-15T12:00:00-03:00',
};

function setup(rows: any[] = []) {
  const repo = {
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (entity: any) => ({ id: 7, ...entity })),
    find: jest.fn(async (_options: any) => rows),
  };
  return { repo, service: new CryptoService(repo as any) };
}

const dbError = (code: string) => new QueryFailedError('insert', [], Object.assign(new Error('db'), { code }));

describe('CryptoService', () => {
  it('stores a MANUAL operation for the current user without exposing the user', async () => {
    const { service, repo } = setup();

    const result = await service.create(dto, user);

    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ user: { id: 1 }, source: 'MANUAL', receivedAsset: 'USDT' }),
    );
    expect(result).toMatchObject({ id: 7, givenAmount: '150000', externalId: 'order-1' });
    expect(result).not.toHaveProperty('user');
  });

  it('answers 400 and stores nothing when a domain rule fails', async () => {
    const { service, repo } = setup();

    await expect(service.create({ ...dto, receivedAsset: 'BTC' }, user)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('answers 409 on a duplicate order number', async () => {
    const { service, repo } = setup();
    repo.save.mockRejectedValueOnce(dbError('23505'));

    await expect(service.create(dto, user)).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not disguise other database errors', async () => {
    const { service, repo } = setup();
    const error = dbError('23502');
    repo.save.mockRejectedValueOnce(error);

    await expect(service.create(dto, user)).rejects.toBe(error);
  });

  it('lists only the current user operations, newest first, with exact amounts', async () => {
    const { service, repo } = setup([{ id: 1, receivedAmount: '0.000000000000000001', givenAmount: null, feeAmount: null, costAmount: null }]);

    const result = await service.findAll({}, user);

    expect(repo.find).toHaveBeenCalledWith({
      where: { user: { id: 1 } },
      order: { executedAt: 'DESC', id: 'DESC' },
    });
    expect(result[0]).toMatchObject({ receivedAmount: '0.000000000000000001', feeAmount: null });
  });

  it.each([
    [{ from: '2026-11-01T00:00:00Z' }, 'moreThanOrEqual'],
    [{ to: '2026-11-30T00:00:00Z' }, 'lessThanOrEqual'],
    [{ from: '2026-11-01T00:00:00Z', to: '2026-11-30T00:00:00Z' }, 'between'],
  ])('filters by %j', async (query, operator) => {
    const { service, repo } = setup();

    await service.findAll(query, user);

    expect(repo.find.mock.calls[0][0].where.executedAt.type).toBe(operator);
  });
});

const stored = (override: object = {}) => ({
  id: 7,
  type: 'P2P_BUY',
  givenAsset: 'ARS',
  givenAmount: '150000.000000000000000000',
  receivedAsset: 'USDT',
  receivedAmount: '100.000000000000000000',
  feeAsset: 'USDT',
  feeAmount: '0.100000000000000000',
  costAmount: null,
  costCurrency: null,
  executedAt: new Date('2026-11-15T15:00:00Z'),
  source: 'MANUAL',
  externalId: 'order-1',
  notes: 'first',
  ...override,
});

/** In-memory repo that honours the { id, user } scope, with one row owned by user 1. */
function setupOwned(override: object = {}) {
  const row: any = stored(override);
  const owns = (where: any) => where.id === row.id && where.user?.id === 1;
  const repo = {
    findOne: jest.fn(async ({ where }: any) => (owns(where) ? { ...row } : null)),
    save: jest.fn(async (entity: any) => ({ ...entity })),
    delete: jest.fn(async (_where: any) => ({ affected: 1 })),
  };
  return { repo, service: new CryptoService(repo as any) };
}

const intruder = { id: 2 } as User;

describe('CryptoService update', () => {
  it('changes only the supplied fields and keeps the rest', async () => {
    const { service, repo } = setupOwned();

    const result = await service.update(7, { receivedAmount: '101.50' }, user);

    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 7, user: { id: 1 } } });
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 7, source: 'MANUAL', externalId: 'order-1', notes: 'first' }),
    );
    expect(result).toMatchObject({
      givenAmount: '150000',
      receivedAmount: '101.5',
      feeAmount: '0.1',
      executedAt: new Date('2026-11-15T15:00:00Z'),
    });
    expect(result).not.toHaveProperty('user');
  });

  it('ignores undefined properties left on the DTO instance', async () => {
    const { service } = setupOwned();

    const result = await service.update(7, { type: undefined, givenAmount: undefined, notes: 'x' }, user);

    expect(result).toMatchObject({ type: 'P2P_BUY', givenAmount: '150000', notes: 'x' });
  });

  it('clears nullable fields sent as null', async () => {
    const { service } = setupOwned();

    const result = await service.update(7, { feeAsset: null, feeAmount: null, externalId: null, notes: null }, user);

    expect(result).toMatchObject({ feeAsset: null, feeAmount: null, externalId: null, notes: null });
  });

  it.each([
    { receivedAsset: 'BTC' },
    { feeAmount: null },
    { givenAmount: '0' },
    { givenAmount: null },
    { costAmount: '1', costCurrency: 'ARS' as const },
    { type: 'OPENING_BALANCE' as const },
  ])('applies the create rules to the merged result of %j', async (changes) => {
    const { service, repo } = setupOwned();

    await expect(service.update(7, changes, user)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('answers not found to a non-owner, even for invalid changes, and changes nothing', async () => {
    const { service, repo } = setupOwned();

    await expect(service.update(7, { givenAmount: '0' }, intruder)).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('does not edit imported operations', async () => {
    const { service, repo } = setupOwned({ source: 'BINANCE' });

    await expect(service.update(7, { notes: 'x' }, user)).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('answers 409 on a duplicate order number', async () => {
    const { service, repo } = setupOwned();
    repo.save.mockRejectedValueOnce(dbError('23505'));

    await expect(service.update(7, { externalId: 'order-2' }, user)).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('CryptoService remove', () => {
  it('deletes the owner operation', async () => {
    const { service, repo } = setupOwned();

    await service.remove(7, user);

    expect(repo.delete).toHaveBeenCalledWith({ id: 7, user: { id: 1 } });
  });

  it('answers not found to a non-owner and for a missing id', async () => {
    const { service, repo } = setupOwned();

    await expect(service.remove(7, intruder)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove(8, user)).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('does not delete imported operations', async () => {
    const { service, repo } = setupOwned({ source: 'BINANCE' });

    await expect(service.remove(7, user)).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.delete).not.toHaveBeenCalled();
  });
});

describe('crypto update DTO', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const body = (value: object) => pipe.transform(value, { type: 'body', metatype: UpdateOperationDto });

  it('accepts partial and clearing changes and drops ownership fields', async () => {
    const result = await body({ notes: null, feeAmount: null, id: 9, source: 'BINANCE', user: { id: 2 } });

    expect(JSON.parse(JSON.stringify(result))).toEqual({ notes: null, feeAmount: null });
  });

  it.each([
    { type: null },
    { type: 'SALE' },
    { executedAt: null },
    { executedAt: '2026-W49-3T10:00:00Z' },
    { givenAmount: 5 },
    { costCurrency: 'EUR' },
    { externalId: 'x'.repeat(65) },
  ])('rejects %j', async (changes) => {
    await expect(body(changes)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('crypto DTOs', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const body = (value: object) => pipe.transform(value, { type: 'body', metatype: CreateOperationDto });

  it('drops client supplied ownership and source', async () => {
    const result = await body({ ...dto, id: 9, source: 'BINANCE', user: { id: 2 } });

    expect({ ...result }).toEqual(dto);
  });

  it.each([
    { givenAmount: 150000 },
    { executedAt: '2026-11-15' },
    { executedAt: '2026-11-15T12:00:00' },
    { executedAt: '2026-02-30T12:00:00Z' },
    { executedAt: '2026-W49-3T10:00:00Z' },
    { executedAt: '2026-336T10:00:00Z' },
    { executedAt: '2026-11-15T12:00:00+99:00' },
    { type: 'SALE' },
    { externalId: 'x'.repeat(65) },
  ])('rejects %j', async (override) => {
    await expect(body({ ...dto, ...override })).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(['yesterday', '2026-W49-3T10:00:00Z', '2026-336T10:00:00Z'])('rejects the list range "%s"', async (value) => {
    for (const query of [{ from: value }, { to: value }]) {
      await expect(pipe.transform(query, { type: 'query', metatype: ListOperationsDto })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
  });
});
