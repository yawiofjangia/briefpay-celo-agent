// log.ts — public activity log: every payment next to the policy line that
// allowed it (cap left, allowlist hit, expiry), so a judge can verify the
// run from onchain data alone.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

export interface ActivityEntry {
  atIso: string;
  action: string;
  amount: string;
  policyNote: string;
  txHash: string;
  /** dry-run | live */
  mode?: "dry-run" | "live";
  service?: string;
}

export function formatEntry(e: ActivityEntry): string {
  return `| ${e.atIso} | ${e.action} | ${e.amount} | ${e.policyNote} | ${e.txHash} |`;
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
      `# BriefPay activity log\n\nEvery payment next to the policy line that allowed it.\n\n${MD_HEADER}`,
    );
  }
  appendFileSync(md, formatEntry(entry) + "\n");
}
