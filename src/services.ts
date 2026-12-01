/**
 * Data services for the morning brief.
 *
 * Intended path: pay per request over x402 (Altana fetchWithX402) on Celo.
 * USD₮ faucet is dry (wallet holds 0 USD₮), so dry-run / unfunded runs use the
 * documented free equivalents below and isolate the payment step (see x402-buy.ts).
 *
 * Service swaps (documented for judges / Muse):
 * - CELO price: CoinMarketCap B402 was unreachable from this VM → CoinGecko simple price
 *   (and DexScreener Celo CELO pools as cross-check). Live x402 URL override: X402_CELO_PRICE_URL.
 * - Corridor FX: Textile RFQ API not publicly reachable without auth → DefiLlama on-chain
 *   USD₮/cNGN/wBRL prices on Celo + CoinGecko NGN/BRL FX to derive indicative corridors.
 *   Override: X402_CORRIDOR_URL.
 * - Gas: no paid gas oracle on Celo x402 found → forno.celo.org eth_gasPrice.
 *   Override: X402_GAS_URL.
 */
import { CELO_RPC_URL_DEFAULT } from "./constants.js";

export type ServiceId = "celo_price" | "corridor_fx" | "celo_gas";

export interface DataService {
  id: ServiceId;
  label: string;
  /** Preferred x402 (or B402) paid endpoint — used when funded + not dry-run. */
  x402Url: string;
  /** Free equivalent used in dry-run / when x402 is unreachable. */
  freeUrl: string;
  /**
   * When true, live mode skips x402 entirely and uses the free/RPC path
   * (e.g. forno eth_gasPrice — not an x402 seller).
   */
  plainFetch?: boolean;
  /** Estimated micro-payment for dry-run audit lines (USD₮ smallest units). */
  estimatedCostSmallest: bigint;
  parse: (body: string) => { value: string; detail?: string };
}

async function httpGet(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`GET ${url} → HTTP ${res.status}`);
  return res.text();
}

function rpcUrl(): string {
  return process.env.CELO_RPC_URL ?? CELO_RPC_URL_DEFAULT;
}

export const SERVICES: readonly DataService[] = [
  {
    id: "celo_price",
    label: "CELO / USD",
    x402Url:
      process.env.X402_CELO_PRICE_URL ??
      "https://api.coinmarketcap.com/data-api/v3/cryptocurrency/detail/chart?id=5567&range=1d",
    freeUrl:
      "https://api.coingecko.com/api/v3/simple/price?ids=celo&vs_currencies=usd",
    estimatedCostSmallest: 10_000n, // 0.01 USD₮
    parse(body) {
      const j = JSON.parse(body) as { celo?: { usd?: number } };
      if (j.celo?.usd != null) return { value: `$${j.celo.usd}` };
      // CMC chart fallback shape
      const points = (j as { data?: { points?: Record<string, { v: number[] }> } })
        .data?.points;
      if (points) {
        const last = Object.values(points).at(-1);
        if (last?.v?.[0] != null) return { value: `$${last.v[0]}` };
      }
      throw new Error("unrecognized CELO price payload");
    },
  },
  {
    id: "corridor_fx",
    label: "USD₮ → cNGN / wBRL (indicative)",
    x402Url:
      process.env.X402_CORRIDOR_URL ??
      "https://coins.llama.fi/prices/current/celo:0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e,celo:0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f,celo:0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
    freeUrl:
      "https://coins.llama.fi/prices/current/celo:0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e,celo:0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f,celo:0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
    estimatedCostSmallest: 15_000n, // 0.015 USD₮
    parse(body) {
      const j = JSON.parse(body) as {
        coins?: Record<string, { symbol?: string; price?: number }>;
      };
      const coins = j.coins ?? {};
      const usdt = Object.values(coins).find((c) =>
        (c.symbol ?? "").toUpperCase().includes("USDT"),
      )?.price;
      const cngn = Object.values(coins).find((c) =>
        (c.symbol ?? "").toUpperCase().includes("CNGN"),
      )?.price;
      const wbrl = Object.values(coins).find((c) =>
        (c.symbol ?? "").toUpperCase().includes("WBRL") ||
        (c.symbol ?? "").toUpperCase().includes("BRL"),
      )?.price;
      if (usdt == null || cngn == null || wbrl == null) {
        throw new Error("missing corridor prices in llama payload");
      }
      const toCngn = usdt / cngn;
      const toWbrl = usdt / wbrl;
      return {
        value: `1 USD₮ ≈ ${toCngn.toFixed(2)} cNGN · ${toWbrl.toFixed(4)} wBRL`,
        detail: `spot USD: USDT=${usdt}, cNGN=${cngn}, wBRL=${wbrl}`,
      };
    },
  },
  {
    id: "celo_gas",
    label: "Celo gas price",
    // forno is a JSON-RPC endpoint, not an x402 seller — never fetchWithX402 it.
    x402Url: process.env.X402_GAS_URL ?? rpcUrl(),
    freeUrl: rpcUrl(),
    plainFetch: true,
    estimatedCostSmallest: 5_000n, // 0.005 USD₮ (dry-run narrative only)
    parse(body) {
      // JSON-RPC response or raw hex
      let hex = body.trim();
      try {
        const j = JSON.parse(body) as { result?: string };
        if (j.result) hex = j.result;
      } catch {
        // raw
      }
      const wei = BigInt(hex);
      const gwei = Number(wei) / 1e9;
      return { value: `${gwei.toFixed(4)} gwei` };
    },
  },
];

/** Fetch free-equivalent body for a service (dry-run / fallback). */
export async function fetchFree(service: DataService): Promise<string> {
  if (service.id === "celo_gas") {
    const res = await fetch(service.freeUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_gasPrice",
        params: [],
      }),
    });
    if (!res.ok) throw new Error(`gas RPC HTTP ${res.status}`);
    return res.text();
  }
  return httpGet(service.freeUrl);
}

export { httpGet };
