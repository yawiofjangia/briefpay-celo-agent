// agent.ts — the daily run loop (agent side, session key only).
// Flow: restore session -> policy view -> for each data service:
//   guard check -> x402 payment (or dry-run) -> collect datum ->
//   compile brief -> append public activity log with policy notes.
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { hasFlag } from "./cli.js";
import { writeBriefArtifacts } from "./brief.js";
import { SESSION_EXPIRY_DAYS } from "./constants.js";
import { resolveAllowlist } from "./policy.js";
import { loadSession } from "./provision.js";
import { SERVICES } from "./services.js";
import {
  buyDatum,
  dryRunPolicy,
  initialPolicyFromSession,
} from "./x402-buy.js";

async function main(): Promise<void> {
  const dryRun = hasFlag("--dry-run") || process.env.BRIEF_DRY_RUN === "1";
  const now = Math.floor(Date.now() / 1000);
  const dateIso = new Date(now * 1000).toISOString();

  console.log(`BriefPay daily run — ${dateIso}`);
  console.log(`Mode: ${dryRun ? "dry-run" : "live"}`);

  let session = null;
  let policy;

  const hasSession =
    existsSync(process.env.SESSION_FILE ?? "./.session.json") &&
    existsSync(process.env.SESSION_KEY_FILE ?? "./secrets/session.key");

  if (hasSession) {
    session = loadSession();
    policy = initialPolicyFromSession(session);
    console.log(`Altana wallet: ${session.walletAddress}`);
    console.log(`Session expiry: ${new Date(session.expiry * 1000).toISOString()}`);
  } else {
    if (!dryRun) {
      throw new Error(
        "No session files — run `npm run provision` first, or pass --dry-run",
      );
    }
    const expiry = now + SESSION_EXPIRY_DAYS * 24 * 60 * 60;
    policy = dryRunPolicy(resolveAllowlist(), expiry);
    console.log("No session on disk — using synthetic dry-run policy view.");
  }

  if (dryRun && session && now >= session.expiry) {
    throw new Error("Session expired — re-provision before running");
  }

  const data = [];
  for (const service of SERVICES) {
    console.log(`\n→ buying ${service.id}…`);
    const result = await buyDatum({
      session,
      policy,
      serviceId: service.id,
      dryRun: dryRun || !session,
      nowUnixSeconds: now,
    });
    policy = result.policy;
    data.push(result.datum);
    console.log(
      `  ${result.datum.label}: ${result.datum.value} (${result.mode}, cap left ${policy.capLeftTodaySmallestUnit})`,
    );
  }

  const paths = writeBriefArtifacts(dateIso, data);
  console.log(`\nBrief written:`);
  console.log(`  ${paths.mdPath}`);
  console.log(`  ${paths.htmlPath}`);
  console.log(`  ${paths.docsMd}`);
  console.log(`Activity log updated (docs/activity-log.json + activity-log.md).`);
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  await main();
}
