/**
 * x402 buyer — payment step clearly isolated from data parsing.
 *
 * Live path: Altana `fetchWithX402` (session key signs ERC-1271 payment;
 * facilitator settles onchain). Per Loops FAQ, x402 settlement txs do NOT
 * carry ERC-8021 calldata tags — attribution for those is via PayTo. BriefPay
 * is a buyer; we never broadcast settlement ourselves.
 *
 * Honesty rule: a live entry may claim a settled payment (real txHash,
 * cap debit) ONLY when an x-payment-response header is present. Free
 * endpoints that return HTTP 200 with no 402 challenge are logged as data
 * fetches (amount 0, txHash null). Plain RPC services (celo_gas) never
 * attempt x402 — they use the same eth_gasPrice path as dry-run.
 *
 * Dry-run / unfunded path: guard-check the payment intent against the local
 * policy view, record a synthetic payment hash, then fetch the free equivalent
 * body. A live run needs only a funded USD₮ balance on the Altana wallet.
 */
import {
  CELO,
  createClient,
  type Session,
} from "@altananetwork/sdk";
import type { Address } from "viem";
import {
  ATTRIBUTION_CODE,
  DAILY_CAP_SMALLEST,
  PERMIT2_ADDRESS,
  USDT_ADDRESS,
} from "./constants.js";
import { checkPayment, type PolicyView } from "./guard.js";
import { formatUsdt, policyNoteForPayment } from "./policy.js";
import {
  SERVICES,
  fetchFree,
  type DataService,
  type ServiceId,
} from "./services.js";
import {
  FREE_ENDPOINT_NOTE,
  activityAction,
  classifyLiveFetch,
  sourceServiceLabel,
} from "./settlement.js";
import { appendActivity } from "./log.js";
import type { BriefDatum } from "./brief.js";

export type BuyResult = {
  datum: BriefDatum;
  policy: PolicyView;
  mode: "dry-run" | "live";
};

function makeClient() {
  return createClient({
    chains: [CELO],
    defaultChainId: CELO.chainId,
    appCode: ATTRIBUTION_CODE,
    agentIdentity: false,
  });
}

function serviceById(id: ServiceId): DataService {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) throw new Error(`unknown service ${id}`);
  return s;
}

/**
 * Pay for one data service (or dry-run the payment) and return a brief datum.
 * Cap bookkeeping is local; onchain Keystore remains source of truth on live.
 * Live free / plain-RPC fetches do not debit the daily cap.
 */
export async function buyDatum(opts: {
  session: Session | null;
  policy: PolicyView;
  serviceId: ServiceId;
  dryRun: boolean;
  nowUnixSeconds?: number;
}): Promise<BuyResult> {
  const service = serviceById(opts.serviceId);
  const now = opts.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  const amount = service.estimatedCostSmallest;

  // Payment intent targets Permit2 — the x402 permit2 rail the session allowlists.
  // Guard still runs for every service (including plain/free) so expiry/allowlist
  // refuse the session flow before any fetch.
  const intent = { to: PERMIT2_ADDRESS as string, amountSmallestUnit: amount };
  const guard = checkPayment(opts.policy, intent, now);
  if (!guard.ok) {
    throw new Error(
      `guard refused ${service.id}: ${guard.reason} (to=${intent.to}, amount=${amount})`,
    );
  }

  const note = policyNoteForPayment({
    allowlistHit: PERMIT2_ADDRESS,
    capLeftSmallest: opts.policy.capLeftTodaySmallestUnit,
    expiryUnixSeconds: opts.policy.expiryUnixSeconds,
  });

  let body: string;
  let txHash: string | null;
  let mode: "dry-run" | "live";
  let pricePaid = formatUsdt(amount);
  let settled = false;

  if (opts.dryRun || !opts.session) {
    // --- PAYMENT STEP (isolated, dry) ---
    txHash = `dry-run:x402:${service.id}:${now}`;
    mode = "dry-run";
    settled = false;
    // --- DATA STEP (free equivalent) ---
    body = await fetchFree(service);
  } else if (service.plainFetch) {
    // --- DATA STEP only (plain RPC / free read — never x402) ---
    mode = "live";
    settled = false;
    txHash = null;
    pricePaid = formatUsdt(0n);
    body = await fetchFree(service);
  } else {
    // --- PAYMENT STEP (live x402) ---
    const client = makeClient();
    const res = await client.fetchWithX402({
      session: opts.session,
      url: service.x402Url,
      chainId: CELO.chainId,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `x402 fetch failed HTTP ${res.status} for ${service.x402Url}: ${errText.slice(0, 200)}`,
      );
    }
    body = await res.text();
    mode = "live";
    const live = classifyLiveFetch(res.headers);
    if (live.kind === "settled") {
      settled = true;
      txHash = live.txHash;
      const paidHeader = res.headers.get("x-payment-amount");
      if (paidHeader) pricePaid = paidHeader;
    } else {
      // Free endpoint answered HTTP 200 with no 402 challenge / payment header.
      settled = false;
      txHash = null;
      pricePaid = formatUsdt(0n);
    }
  }

  // Debit local cap only for dry-run narrative or a real live settlement.
  const debitCap = mode === "dry-run" || settled;
  const nextPolicy: PolicyView = {
    ...opts.policy,
    capLeftTodaySmallestUnit: debitCap
      ? opts.policy.capLeftTodaySmallestUnit - amount
      : opts.policy.capLeftTodaySmallestUnit,
  };

  const dryRun = mode === "dry-run";
  const policyNote =
    mode === "live" && !settled ? `${note}; ${FREE_ENDPOINT_NOTE}` : note;

  appendActivity({
    atIso: new Date(now * 1000).toISOString(),
    action: activityAction(service.id, { dryRun, settled }),
    amount: pricePaid,
    policyNote,
    txHash,
    mode,
    service: service.id,
  });

  return {
    mode,
    policy: nextPolicy,
    datum: {
      label: service.label,
      value: service.parse(body).value,
      sourceService: sourceServiceLabel(service.id, { dryRun, settled }),
      pricePaid,
      txHash,
      settled,
    },
  };
}

export function initialPolicyFromSession(
  session: Session,
  capLeft: bigint = session.permissions.spend?.find(
    (s) => s.token?.toLowerCase() === USDT_ADDRESS.toLowerCase(),
  )?.limit ?? 0n,
): PolicyView {
  const allowlist = (session.permissions.calls ?? [])
    .map((c) => ("to" in c ? c.to : undefined))
    .filter((a): a is Address => !!a);
  return {
    expiryUnixSeconds: session.expiry,
    allowlist,
    capLeftTodaySmallestUnit: capLeft,
  };
}

/** Dry-run policy when no session file exists yet. */
export function dryRunPolicy(allowlist: readonly Address[], expiry: number): PolicyView {
  return {
    expiryUnixSeconds: expiry,
    allowlist: [...allowlist],
    capLeftTodaySmallestUnit: DAILY_CAP_SMALLEST,
  };
}
