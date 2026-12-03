import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { trimDecimal } from './domain/operation-rules';

/**
 * The request is a constant: nothing about users or their holdings is ever sent to Binance.
 */
const ASSETS = ['BTC', 'ETH', 'BNB', 'USDC'];
const SYMBOLS = JSON.stringify(ASSETS.map((asset) => `${asset}USDT`));
const TICKER_URL = `https://data-api.binance.vision/api/v3/ticker/price?symbols=${encodeURIComponent(SYMBOLS)}`;
const TIMEOUT_MS = 5_000;
const CACHE_MS = 30_000;
const PRICE = /^\d+(\.\d+)?$/;

export interface CryptoPrices {
  /** USDT per unit, by asset. An asset without a known price is absent. */
  prices: Record<string, string>;
  fetchedAt: string;
  /** True when Binance could not be reached and these are older prices. */
  stale: boolean;
}

@Injectable()
export class CryptoPricesService {
  private readonly logger = new Logger(CryptoPricesService.name);
  private cache?: { prices: Record<string, string>; at: number };

  async getPrices(): Promise<CryptoPrices> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.view(false);

    try {
      this.cache = { prices: await this.fetchPrices(), at: Date.now() };
      return this.view(false);
    } catch (error) {
      this.logger.warn(`Could not fetch Binance prices: ${(error as Error).message}`);
      if (this.cache) return this.view(true);
      throw new ServiceUnavailableException('Crypto prices are unavailable');
    }
  }

  private async fetchPrices(): Promise<Record<string, string>> {
    const response = await fetch(TICKER_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`status ${response.status}`);

    const body: unknown = await response.json();
    if (!Array.isArray(body)) throw new Error('unexpected body');

    const prices: Record<string, string> = {};
    for (const asset of ASSETS) {
      const price: unknown = body.find((ticker) => ticker?.symbol === `${asset}USDT`)?.price;
      if (typeof price === 'string' && PRICE.test(price) && /[1-9]/.test(price)) {
        prices[asset] = trimDecimal(price);
      }
    }
    if (!Object.keys(prices).length) throw new Error('no usable price');
    return { USDT: '1', ...prices };
  }

  private view(stale: boolean): CryptoPrices {
    const { prices, at } = this.cache!;
    return { prices, fetchedAt: new Date(at).toISOString(), stale };
  }
}
