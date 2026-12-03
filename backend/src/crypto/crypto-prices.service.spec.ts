import 'reflect-metadata';
import { ServiceUnavailableException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtGuard } from '../common/guards/jwt.guard';
import { CryptoController } from './crypto.controller';
import { CryptoPricesService } from './crypto-prices.service';

const START = new Date('2026-12-02T12:00:00.000Z');

const tickers = [
  { symbol: 'BTCUSDT', price: '97000.12000000' },
  { symbol: 'ETHUSDT', price: '3600.50000000' },
  { symbol: 'BNBUSDT', price: '650.00000000' },
  { symbol: 'USDCUSDT', price: '0.99990000' },
];

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const prices = { USDT: '1', BTC: '97000.12', ETH: '3600.5', BNB: '650', USDC: '0.9999' };

describe('CryptoPricesService', () => {
  let fetchMock: jest.SpyInstance;
  let service: CryptoPricesService;
  const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);

  beforeEach(() => {
    jest.useFakeTimers({ now: START });
    fetchMock = jest.spyOn(global, 'fetch').mockImplementation(async () => answer(tickers));
    service = new CryptoPricesService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('returns USDT prices as trimmed strings with the fetch time', async () => {
    await expect(service.getPrices()).resolves.toEqual({
      prices,
      fetchedAt: START.toISOString(),
      stale: false,
    });
  });

  it('requests only the fixed symbol list, with a timeout and nothing else', async () => {
    await service.getPrices();

    const [url, init] = fetchMock.mock.calls[0];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://data-api.binance.vision/api/v3/ticker/price');
    expect([...parsed.searchParams.keys()]).toEqual(['symbols']);
    expect(JSON.parse(parsed.searchParams.get('symbols')!)).toEqual(['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'USDCUSDT']);
    expect(Object.keys(init)).toEqual(['signal']);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('serves the cache for 30 seconds and then fetches again', async () => {
    await service.getPrices();
    advance(29_999);
    await service.getPrices();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    advance(1);
    const result = await service.getPrices();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.fetchedAt).toBe('2026-12-02T12:00:30.000Z');
  });

  const failures: [string, () => Promise<Response>][] = [
    ['a network error or timeout', async () => Promise.reject(new Error('timeout'))],
    ['an error status', async () => answer({ msg: 'banned' }, 418)],
    ['a body that is not a list', async () => answer({ msg: 'odd' })],
    ['a body that is not JSON', async () => new Response('<html>')],
    ['no usable price', async () => answer([{ symbol: 'BTCUSDT', price: '0.00000000' }])],
  ];

  it.each(failures)('answers 503 without a cache on %s', async (_name, failure) => {
    fetchMock.mockImplementation(failure);

    await expect(service.getPrices()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it.each(failures)('serves the old cache marked as stale on %s', async (_name, failure) => {
    await service.getPrices();
    advance(60_000);
    fetchMock.mockImplementation(failure);

    await expect(service.getPrices()).resolves.toEqual({ prices, fetchedAt: START.toISOString(), stale: true });
  });

  it('omits missing, invalid and unrequested symbols', async () => {
    fetchMock.mockImplementation(async () =>
      answer([tickers[0], { symbol: 'ETHUSDT', price: 3600 }, { symbol: 'DOGEUSDT', price: '1' }, null]),
    );

    expect((await service.getPrices()).prices).toEqual({ USDT: '1', BTC: '97000.12' });
  });
});

describe('crypto prices route', () => {
  it('is behind the JWT guard and passes no user data to the service', async () => {
    const getPrices = jest.fn();
    const controller = new CryptoController({} as any, { getPrices } as any);

    controller.prices();

    expect(Reflect.getMetadata(GUARDS_METADATA, CryptoController)).toContain(JwtGuard);
    expect(getPrices).toHaveBeenCalledWith();
  });
});
