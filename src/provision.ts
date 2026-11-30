// provision.ts — OWNER side. Creates the Altana smart wallet on Celo mainnet
// and grants the agent a session key: 0.10 USD₮/day, allowlist, 7-day expiry.
// The policy is enforced onchain by the Altana Keystore and revocable in one tx.
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  CELO,
  createClient,
  createPrivateKeySigner,
  deserializeSession,
  serializeSession,
  signerFromPrivateKey,
  type Session,
  type SerializedSession,
} from "@altananetwork/sdk";
import type { Address, Hex } from "viem";
import { hasFlag } from "./cli.js";
import {
  ATTRIBUTION_CODE,
  DAILY_CAP_SMALLEST,
  SESSION_EXPIRY_DAYS,
  USDT_ADDRESS,
} from "./constants.js";
import { formatUsdt, policyLines, resolveAllowlist } from "./policy.js";
import { loadProjectKeypair } from "./wallet.js";

function sessionFilePath(): string {
  return resolve(process.env.SESSION_FILE ?? "./.session.json");
}

function sessionKeyPath(): string {
  return resolve(process.env.SESSION_KEY_FILE ?? "./secrets/session.key");
}

function makeAltanaClient() {
  // appCode embeds the Loops ERC-8021 code on every Altana execute/grant/revoke.
  // Altana always prefixes "altana"; the Loops indexer matches our code in the tag.
  return createClient({
    chains: [CELO],
    defaultChainId: CELO.chainId,
    appCode: ATTRIBUTION_CODE,
    // BriefPay registers its own ERC-8004 identity via src/register.ts.
    agentIdentity: false,
  });
}

export function buildSessionPermissions(allowlist: readonly Address[]) {
  return {
    calls: allowlist.map((to) => ({ to })),
    spend: [
      {
        token: USDT_ADDRESS,
        limit: DAILY_CAP_SMALLEST,
        period: "day" as const,
      },
    ],
  };
}

function saveSession(session: Session): void {
  const metaPath = sessionFilePath();
  const keyPath = sessionKeyPath();
  mkdirSync(dirname(keyPath), { recursive: true });
  const serialized = serializeSession(session);
  writeFileSync(metaPath, JSON.stringify(serialized, null, 2) + "\n", {
    mode: 0o600,
  });
  const pk = (session.signer as { _privateKey?: Hex })._privateKey;
  if (!pk) {
    throw new Error(
      "Session signer has no recoverable private key; pass sessionSigner next time",
    );
  }
  writeFileSync(keyPath, pk + "\n", { mode: 0o600 });
  console.log(`Wrote session metadata → ${metaPath}`);
  console.log(`Wrote session key      → ${keyPath} (gitignored; mode 600)`);
}

export function loadSession(): Session {
  const stored = JSON.parse(
    readFileSync(sessionFilePath(), "utf8"),
  ) as SerializedSession;
  const pk = readFileSync(sessionKeyPath(), "utf8").trim() as Hex;
  return deserializeSession(stored, signerFromPrivateKey(pk));
}

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, rej) => {
        timer = setTimeout(
          () => rej(new Error(`${label} timed out after ${ms}ms`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function provision(dryRun: boolean): Promise<void> {
  const owner = loadProjectKeypair();
  const admin = signerFromPrivateKey(owner.privateKey);
  const allowlist = resolveAllowlist();
  const expiry =
    Math.floor(Date.now() / 1000) + SESSION_EXPIRY_DAYS * 24 * 60 * 60;
  const permissions = buildSessionPermissions(allowlist);
  const sessionSigner = createPrivateKeySigner();

  // Private-key Altana wallets use EIP-7702 at the owner EOA address
  // (see planAccountProvisioning in @altananetwork/sdk).
  const predictedWallet = owner.address;

  console.log("\n" + policyLines({
    walletAddress: predictedWallet,
    sessionPublicKey: sessionSigner.publicKey,
    expiryUnixSeconds: expiry,
    allowlist,
  }));
  console.log(`\nOwner EOA (= Altana wallet under EIP-7702): ${owner.address}`);
  console.log(`Dry-run:   ${dryRun}`);
  console.log(`Attribution appCode on Altana txs: ${ATTRIBUTION_CODE}`);
  console.log(`Daily cap smallest units: ${DAILY_CAP_SMALLEST} (${formatUsdt(DAILY_CAP_SMALLEST)})`);
  console.log("\nPermissions payload (grantSession):");
  console.log(
    JSON.stringify(
      {
        ...permissions,
        spend: permissions.spend.map((s) => ({
          ...s,
          limit: s.limit.toString(),
        })),
        x402Tokens: [USDT_ADDRESS],
        expiry,
      },
      null,
      2,
    ),
  );

  if (dryRun) {
    console.log(
      "\n[dry-run] Built policy + session signer. Skipping createWallet/grantSession",
    );
    console.log(
      "[dry-run] (createWallet also provisions Ethereum via CELO.provisionAlso and can hang",
    );
    console.log(
      "[dry-run]  behind a slow relay — Muse runs live provision with network access).",
    );
    console.log("[dry-run] No mainnet transaction sent.");
    console.log("Live: npm run provision   (omit --dry-run; needs CELO for relay fee)");
    return;
  }

  const client = makeAltanaClient();
  console.log("\nCreating Altana smart wallet (counterfactual relay register)…");
  const wallet = await withTimeout(
    client.createWallet({ signer: admin }),
    120_000,
    "createWallet",
  );
  console.log(`Altana wallet address: ${wallet.address}`);

  console.log("Granting session on Celo mainnet…");
  const result = await client.grantSession({
    wallet,
    signer: admin,
    permissions,
    expiry,
    sessionSigner,
    x402Tokens: [USDT_ADDRESS],
    chainId: CELO.chainId,
  });
  console.log(`grantSession tx: ${result.transactionHash ?? "(see legs)"}`);
  console.log(`status: ${result.status}`);
  console.log(
    "\n" +
      policyLines({
        walletAddress: wallet.address,
        sessionPublicKey: result.publicKey,
        expiryUnixSeconds: result.expiry,
        allowlist,
      }),
  );
  saveSession(result);
}

async function revoke(dryRun: boolean): Promise<void> {
  const owner = loadProjectKeypair();
  const admin = signerFromPrivateKey(owner.privateKey);

  if (!existsSync(sessionFilePath()) || !existsSync(sessionKeyPath())) {
    throw new Error("No session files found — nothing to revoke");
  }
  const session = loadSession();
  console.log(
    "\n" +
      policyLines({
        walletAddress: session.walletAddress,
        sessionPublicKey: session.publicKey,
        expiryUnixSeconds: session.expiry,
        allowlist: resolveAllowlist(),
      }),
  );

  if (dryRun) {
    console.log("\n[dry-run] Would call client.revokeSession for the session above.");
    console.log("[dry-run] No transaction sent.");
    return;
  }

  const client = makeAltanaClient();
  const result = await client.revokeSession({
    wallet: { address: session.walletAddress },
    signer: admin,
    session,
  });
  console.log(`revokeSession status: ${result.status}`);
  console.log(`transactionHash: ${result.transactionHash ?? "(see legs)"}`);
}

async function main(): Promise<void> {
  const dryRun = hasFlag("--dry-run");
  if (hasFlag("--revoke")) {
    await revoke(dryRun);
  } else {
    await provision(dryRun);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  await main();
}
