// Human-readable session policy — printed at provision and next to every payment.
import type { Address } from "viem";
import {
  DAILY_CAP_SMALLEST,
  DEFAULT_ALLOWLIST,
  SESSION_EXPIRY_DAYS,
  USDT_ADDRESS,
  USDT_DECIMALS,
} from "./constants.js";
import { PERMIT2_ADDRESS } from "@altananetwork/sdk";

export function formatUsdt(smallest: bigint): string {
  const neg = smallest < 0n;
  const v = neg ? -smallest : smallest;
  const whole = v / 10n ** BigInt(USDT_DECIMALS);
  const frac = (v % 10n ** BigInt(USDT_DECIMALS))
    .toString()
    .padStart(USDT_DECIMALS, "0")
    .replace(/0+$/, "");
  const body = frac.length ? `${whole}.${frac}` : `${whole}`;
  return `${neg ? "-" : ""}${body} USD₮`;
}

export function resolveAllowlist(): Address[] {
  const extra = (process.env.ALLOWLIST_EXTRA ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as Address[];
  const set = new Set<string>([
    ...DEFAULT_ALLOWLIST.map((a) => a.toLowerCase()),
    ...extra.map((a) => a.toLowerCase()),
  ]);
  return [...set] as Address[];
}

export function policyLines(opts: {
  walletAddress?: string;
  sessionPublicKey?: string;
  expiryUnixSeconds: number;
  allowlist: readonly Address[];
  capSmallest?: bigint;
}): string {
  const cap = opts.capSmallest ?? DAILY_CAP_SMALLEST;
  const expiryIso = new Date(opts.expiryUnixSeconds * 1000).toISOString();
  const lines = [
    "BriefPay Altana session policy",
    "--------------------------------",
    `Spend cap:     ${formatUsdt(cap)} / day (onchain-enforced)`,
    `Expiry:        ${expiryIso} (unix ${opts.expiryUnixSeconds}; ${SESSION_EXPIRY_DAYS} days from grant)`,
    `Allowlist:`,
    ...opts.allowlist.map((a) => {
      const tag =
        a.toLowerCase() === USDT_ADDRESS.toLowerCase()
          ? "USD₮ token"
          : a.toLowerCase() === PERMIT2_ADDRESS.toLowerCase()
            ? "Permit2 (x402 rail)"
            : "extra";
      return `  - ${a}  (${tag})`;
    }),
  ];
  if (opts.walletAddress) lines.push(`Altana wallet: ${opts.walletAddress}`);
  if (opts.sessionPublicKey)
    lines.push(`Session key:   ${opts.sessionPublicKey.slice(0, 20)}…`);
  lines.push("Revocable:     one transaction (npm run revoke)");
  return lines.join("\n");
}

/** One-line policy note for the audit log next to a payment. */
export function policyNoteForPayment(opts: {
  allowlistHit: Address;
  capLeftSmallest: bigint;
  expiryUnixSeconds: number;
}): string {
  return (
    `allowlist=${opts.allowlistHit}; ` +
    `capLeft=${formatUsdt(opts.capLeftSmallest)}; ` +
    `expiry=${opts.expiryUnixSeconds}`
  );
}
