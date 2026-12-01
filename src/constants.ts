// Shared Celo mainnet constants for BriefPay (Track 4).
import { PERMIT2_ADDRESS } from "@altananetwork/sdk";
import type { Address } from "viem";

/** Loops-issued ERC-8021 attribution code — must appear on every counted tx. */
export const ATTRIBUTION_CODE = "celo_4cc089217227" as const;

export const CELO_CHAIN_ID = 42220 as const;
export const CELO_RPC_URL_DEFAULT = "https://forno.celo.org" as const;

/** Project owner / payout EOA (dedicated hackathon wallet). */
export const OWNER_ADDRESS =
  "0xAd80707A9Fc2d38C6232119151D08C6f0061587e" as Address;

/** Celo mainnet USD₮ (6 decimals). */
export const USDT_ADDRESS =
  "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address;

export const USDT_DECIMALS = 6;
/** 0.10 USD₮/day spend cap in smallest units. */
export const DAILY_CAP_SMALLEST = 100_000n;

export const SESSION_EXPIRY_DAYS = 7;

/** ERC-8004 Identity Registry on Celo mainnet. */
export const ERC8004_REGISTRY =
  "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as Address;

/**
 * Session allowlist: the session key may only call these contracts.
 * USD₮ (transfers/approvals) + Permit2 (x402 permit2 rail settler path).
 * Additional buy/facilitator addresses can be appended via ALLOWLIST_EXTRA.
 */
export const DEFAULT_ALLOWLIST: readonly Address[] = [
  USDT_ADDRESS,
  PERMIT2_ADDRESS,
];

export const AGENT_URI_DEFAULT =
  "https://raw.githubusercontent.com/yawiofjangia/briefpay-celo-agent/main/agent.json";

export { PERMIT2_ADDRESS };
