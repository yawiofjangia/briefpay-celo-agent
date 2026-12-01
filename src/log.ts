// log.ts — public activity log: every fetch/payment next to the policy line
// that gated it (cap left, allowlist hit, expiry). Settled buys carry a real
// txHash; free-endpoint fetches use amount 0 and txHash null ("none" in md).
import { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

export interface ActivityEntry {
  atIso: string;
  action: string;
  amount: string;
  policyNote: string;
  /** Real / dry-run synthetic hash, or null when free (no settlement). */
  txHash: string | null;
  /** dry-run | live */
  mode?: "dry-run" | "live";
  service?: string;
}

export function formatEntry(e: ActivityEntry): string {
  const tx = e.txHash == null ? "none" : e.txHash;
  return `| ${e.atIso} | ${e.action} | ${e.amount} | ${e.policyNote} | ${tx} |`;
}

const MD_HEADER =
  `| at (UTC) | action | amount | policy | tx |\n| --- | --- | --- | --- | --- |\n`;

function paths() {
  return {
    md: resolve(process.env.ACTIVITY_LOG_MD ?? "./activity-log.md"),
    json: resolve(process.env.ACTIVITY_LOG_JSON ?? "./docs/activity-log.json"),
  };
}

export function loadActivityLog(): ActivityEntry[] {
  const { json } = paths();
  if (!existsSync(json)) return [];
  try {
    return JSON.parse(readFileSync(json, "utf8")) as ActivityEntry[];
  } catch {
    return [];
  }
}

export function appendActivity(entry: ActivityEntry): void {
  const { md, json } = paths();
  mkdirSync(dirname(json), { recursive: true });

  const all = loadActivityLog();
  all.push(entry);
  writeFileSync(json, JSON.stringify(all, null, 2) + "\n");

  if (!existsSync(md)) {
    writeFileSync(
      md,
      `# BriefPay activity log\n\nEvery fetch/payment next to the policy that gated it. ` +
        `Settled x402 buys have a real tx; free-endpoint fetches are amount 0 / tx none.\n\n${MD_HEADER}`,
    );
  }
  appendFileSync(md, formatEntry(entry) + "\n");
}
