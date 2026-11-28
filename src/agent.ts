// agent.ts — the daily run loop (agent side, session key only).
// Flow: restore session -> read policy from the Keystore -> for each data
// service: guard check -> x402 payment inside the cap -> collect datum ->
// compile the brief -> append the public activity log with tx hashes.
//
// TODO (Days 3-4 of the build plan): wire the x402 client and the data
// services; every non-x402 transaction must carry the attribution tag.

async function main(): Promise<void> {
  throw new Error("Not implemented yet — Days 3-4 of the build plan (see ../PREP.md).");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
