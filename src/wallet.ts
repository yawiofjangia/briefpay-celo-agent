// Load the project owner keypair. Never print, log, or commit the private key.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Address, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { OWNER_ADDRESS } from "./constants.js";

export interface ProjectKeypair {
  address: Address;
  privateKey: Hex;
  account: ReturnType<typeof privateKeyToAccount>;
}

function defaultKeypairPath(): string {
  if (process.env.CELO_KEYPAIR_PATH) return resolve(process.env.CELO_KEYPAIR_PATH);
  // repo/src → ../../celo-wallet-v2.json (sibling of repo/; v2 is the live
  // wallet — the v1 wallet's nonce poisoned the Altana relay auth check).
  const here = dirname(fileURLToPath(import.meta.url));
  const v2 = resolve(here, "../../celo-wallet-v2.json");
  if (existsSync(v2)) return v2;
  return resolve(here, "../../celo-wallet.json");
}

/**
 * Reads ../celo-wallet.json (or CELO_KEYPAIR_PATH). Returns the account;
 * callers must never log the private key.
 */
export function loadProjectKeypair(): ProjectKeypair {
  const path = defaultKeypairPath();
  const raw = JSON.parse(readFileSync(path, "utf8")) as {
    address?: string;
    privateKey?: string;
  };
  if (!raw.privateKey || !raw.address) {
    throw new Error(`Keypair file missing address/privateKey fields: ${path}`);
  }
  const privateKey = (
    raw.privateKey.startsWith("0x") ? raw.privateKey : `0x${raw.privateKey}`
  ) as Hex;
  const account = privateKeyToAccount(privateKey);
  if (account.address.toLowerCase() !== raw.address.toLowerCase()) {
    throw new Error("Keypair address does not match derived address");
  }
  if (account.address.toLowerCase() !== OWNER_ADDRESS.toLowerCase()) {
    throw new Error(
      `Unexpected owner address ${account.address}; expected ${OWNER_ADDRESS}`,
    );
  }
  return { address: account.address, privateKey, account };
}
