// provision.ts — OWNER side. Run by the human owner, never by the agent.
// Creates the Altana smart wallet on Celo mainnet and grants the agent a
// session key bounded by: spend cap, contract allowlist, expiry.
// The policy is enforced onchain by the Altana Keystore and is revocable
// in one transaction (revokeSession).
//
// TODO (Day 2 of the build plan): wire @altananetwork/sdk createWallet /
// grantSession / serializeSession against Celo mainnet; persist the
// serialized session (JSON-safe, no secret) to SESSION_FILE and keep the
// session signer key in a local secret store outside git.

export const SESSION_POLICY = {
  // 0.10 USD₮ per day, in the token's smallest unit — set at provision time.
  spendCapPerDay: "0.10 USD₮ (exact smallest-unit value set in provision)",
  // Only these contracts may be called by the session key.
  allowlist: [
    "USD₮ token on Celo mainnet: 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
    "Celo x402 facilitator / buy service contracts (addresses pinned at provision time)",
  ],
  expiryDays: 7,
} as const;

async function main(): Promise<void> {
  throw new Error("Not implemented yet — Day 2 of the build plan (see ../PREP.md).");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
