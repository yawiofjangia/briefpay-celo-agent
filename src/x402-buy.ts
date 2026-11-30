/**
 * x402 buyer — payment step clearly isolated from data parsing.
 *
 * Live path: Altana `fetchWithX402` (session key signs ERC-1271 payment;
 * facilitator settles onchain). Per Loops FAQ, x402 settlement txs do NOT
 * carry ERC-8021 calldata tags — attribution for those is via PayTo. BriefPay
 * is a buyer; we never broadcast settlement ourselves.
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
  let txHash: string;
  let mode: "dry-run" | "live";
  let pricePaid = formatUsdt(amount);

  if (opts.dryRun || !opts.session) {
    // --- PAYMENT STEP (isolated, dry) ---
    txHash = `dry-run:x402:${service.id}:${now}`;
    mode = "dry-run";
    // --- DATA STEP (free equivalent) ---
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
      // Fall back to free data but still fail the payment narrative clearly.
      const errText = await res.text().catch(() => "");
      throw new Error(
        `x402 fetch failed HTTP ${res.status} for ${service.x402Url}: ${errText.slice(0, 200)}`,
      );
    }
    body = await res.text();
    txHash =
      res.headers.get("x-payment-response") ??
      res.headers.get("X-PAYMENT-RESPONSE") ??
      `x402:${service.id}:${res.headers.get("x-request-id") ?? now}`;
    mode = "live";
    const paidHeader = res.headers.get("x-payment-amount");
    if (paidHeader) pricePaid = paidHeader;
  }

  const parsed = service.parse(body);
  const nextPolicy: PolicyView = {
    ...opts.policy,
    capLeftTodaySmallestUnit: opts.policy.capLeftTodaySmallestUnit - amount,
  };

  appendActivity({
    atIso: new Date(now * 1000).toISOString(),
    action: `x402 buy:${service.id}`,
    amount: pricePaid,
    policyNote: note,
    txHash,
    mode,
    service: service.id,
  });

  return {
    mode,
    policy: nextPolicy,
    datum: {
      label: service.label,
      value: parsed.value,
      sourceService: `${service.id}${mode === "dry-run" ? " (free fallback; payment dry-run)" : " (x402)"}`,
      pricePaid,
      txHash,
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
