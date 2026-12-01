/**
 * Honest settlement classification for live fetches.
 *
 * An activity entry may claim a settled payment (real txHash / cap debit)
 * ONLY when an x402 402 was answered and an x-payment-response header exists.
 * Free-endpoint HTTP 200s in live mode are data fetches, not buys.
 */

export const FREE_ENDPOINT_NOTE = "free endpoint — no settlement";

export type HeaderReader = { get(name: string): string | null };

/** Extract the settlement proof header from an x402 response, if any. */
export function paymentResponseFromHeaders(headers: HeaderReader): string | null {
  return (
    headers.get("x-payment-response") ??
    headers.get("X-PAYMENT-RESPONSE") ??
    null
  );
}

export type LiveFetchKind = "settled" | "free";

export function classifyLiveFetch(headers: HeaderReader): {
  kind: LiveFetchKind;
  txHash: string | null;
} {
  const payment = paymentResponseFromHeaders(headers);
  if (payment) return { kind: "settled", txHash: payment };
  return { kind: "free", txHash: null };
}

/** Citation fragment for brief figures (paid vs free vs dry-run synthetic). */
export function citeBriefPayment(d: {
  settled: boolean;
  pricePaid: string;
  txHash: string | null;
}): string {
  if (d.settled && d.txHash) {
    return `paid ${d.pricePaid}, tx ${d.txHash}`;
  }
  if (d.txHash != null) {
    // dry-run keeps a synthetic hash next to the estimated price
    return `paid ${d.pricePaid}, tx ${d.txHash}`;
  }
  return `paid 0 — ${FREE_ENDPOINT_NOTE}`;
}

export function activityAction(
  serviceId: string,
  opts: { dryRun: boolean; settled: boolean },
): string {
  if (opts.dryRun || opts.settled) return `x402 buy:${serviceId}`;
  return `data fetch:${serviceId}`;
}

export function sourceServiceLabel(
  serviceId: string,
  opts: { dryRun: boolean; settled: boolean },
): string {
  if (opts.dryRun) return `${serviceId} (free fallback; payment dry-run)`;
  if (opts.settled) return `${serviceId} (x402 settled)`;
  return `${serviceId} (${FREE_ENDPOINT_NOTE})`;
}
