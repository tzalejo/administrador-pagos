import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CryptoService } from './crypto.service';
import { MonthlyTotalsDto } from './dto/monthly-totals.dto';
import type { User } from '../users/user.entity';

const user = { id: 1 } as User;

function setup(rows: object[]) {
  const repo = { query: jest.fn(async (_sql: string, _params: unknown[]) => rows) };
  return { repo, service: new CryptoService(repo as any) };
}

describe('CryptoService holdings', () => {
  it('queries only the current user and returns exact trimmed quantities', async () => {
    const { service, repo } = setup([
      { asset: 'BTC', quantity: '0.000000000000000001' },
      { asset: 'ETH', quantity: '-0.500000000000000000' },
      { asset: 'USDT', quantity: '40.000000000000000000' },
    ]);

    await expect(service.holdings(user)).resolves.toEqual([
      { asset: 'BTC', quantity: '0.000000000000000001' },
      { asset: 'ETH', quantity: '-0.5' },
      { asset: 'USDT', quantity: '40' },
    ]);
    const [sql, params] = repo.query.mock.calls[0];
    expect(sql).toContain('"userId" = $1');
    expect(sql).toContain("leg.asset NOT IN ('ARS', 'USD')");
    expect(params).toEqual([1]);
  });
});

describe('CryptoService monthly totals', () => {
  it('groups the rows by month and keeps swaps apart from purchases', async () => {
    const { service, repo } = setup([
      { month: '2026-12', kind: 'swapIn', asset: 'ETH', quantity: '0.020000000000000000' },
      { month: '2026-12', kind: 'swapOut', asset: 'USDT', quantity: '60.000000000000000000' },
      { month: '2026-11', kind: 'bought', asset: 'USDT', quantity: '100.000000000000000000' },
      { month: '2026-11', kind: 'spent', asset: 'ARS', quantity: '150000.000000000000000000' },
    ]);

    await expect(service.monthlyTotals(2026, user)).resolves.toEqual([
      {
        month: '2026-12',
        spent: [],
        bought: [],
        swapsIn: [{ asset: 'ETH', quantity: '0.02' }],
        swapsOut: [{ asset: 'USDT', quantity: '60' }],
      },
      {
        month: '2026-11',
        spent: [{ asset: 'ARS', quantity: '150000' }],
        bought: [{ asset: 'USDT', quantity: '100' }],
        swapsIn: [],
        swapsOut: [],
      },
    ]);
    const [sql, params] = repo.query.mock.calls[0];
    expect(sql).toContain('"userId" = $1');
    expect(sql).toContain('America/Argentina/Buenos_Aires');
    expect(params).toEqual([1, 2026]);
  });

  it('keeps ARS and USD spending of a month apart', async () => {
    const { service } = setup([
      { month: '2026-11', kind: 'spent', asset: 'ARS', quantity: '150000.000000000000000000' },
      { month: '2026-11', kind: 'spent', asset: 'USD', quantity: '200.500000000000000000' },
    ]);

    const [total] = await service.monthlyTotals(2026, user);

    expect(total.spent).toEqual([
      { asset: 'ARS', quantity: '150000' },
      { asset: 'USD', quantity: '200.5' },
    ]);
  });

  it('is empty when there are no purchases or swaps', async () => {
    const { service } = setup([]);

    await expect(service.monthlyTotals(2026, user)).resolves.toEqual([]);
  });
});

describe('monthly totals DTO', () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const query = (value: object) => pipe.transform(value, { type: 'query', metatype: MonthlyTotalsDto });

  it('turns the year into an integer', async () => {
    await expect(query({ year: '2026' })).resolves.toMatchObject({ year: 2026 });
  });

  it.each([{}, { year: '' }, { year: 'abc' }, { year: '2026.5' }, { year: '1999' }, { year: '10000' }])(
    'rejects %j',
    async (value) => {
      await expect(query(value)).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
