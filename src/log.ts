// log.ts — public activity log: every payment next to the policy line that
// allowed it (cap left, allowlist hit, expiry), so a judge can verify the
// run from onchain data alone.

export interface ActivityEntry {
  atIso: string;
  action: string;
  amount: string;
  policyNote: string;
  txHash: string;
}

export function formatEntry(e: ActivityEntry): string {
  return `| ${e.atIso} | ${e.action} | ${e.amount} | ${e.policyNote} | ${e.txHash} |`;
}
