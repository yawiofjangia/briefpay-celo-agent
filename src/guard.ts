// guard.ts — agent-side pre-flight checks before every payment.
// The onchain Keystore is the source of truth; the guard re-reads it so the
// agent refuses locally (before wasting gas) when a payment would revert:
// expired session, contract outside the allowlist, or cap exceeded.

export interface PolicyView {
  expiryUnixSeconds: number;
  allowlist: readonly string[];
  capLeftTodaySmallestUnit: bigint;
}

export interface PaymentIntent {
  to: string;
  amountSmallestUnit: bigint;
}

export type GuardResult =
  | { ok: true }
  | { ok: false; reason: "expired" | "not_allowlisted" | "over_cap" };

export function checkPayment(
  policy: PolicyView,
  intent: PaymentIntent,
  nowUnixSeconds: number,
): GuardResult {
  if (nowUnixSeconds >= policy.expiryUnixSeconds) return { ok: false, reason: "expired" };
  const allowed = policy.allowlist.some(
    (addr) => addr.toLowerCase() === intent.to.toLowerCase(),
  );
  if (!allowed) return { ok: false, reason: "not_allowlisted" };
  if (intent.amountSmallestUnit > policy.capLeftTodaySmallestUnit)
    return { ok: false, reason: "over_cap" };
  return { ok: true };
}
