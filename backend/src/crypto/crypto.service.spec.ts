import 'reflect-metadata';
import { BadRequestException, ConflictException, ValidationPipe } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { CryptoService } from './crypto.service';
import { CreateOperationDto } from './dto/create-operation.dto';
import { ListOperationsDto } from './dto/list-operations.dto';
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
    { type: 'SALE' },
    { externalId: 'x'.repeat(65) },
  ])('rejects %j', async (override) => {
    await expect(body({ ...dto, ...override })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an invalid list range', async () => {
    await expect(
      pipe.transform({ from: 'yesterday' }, { type: 'query', metatype: ListOperationsDto }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
