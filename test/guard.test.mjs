// Guard tests — run with `npm test` (node --test). Plain .mjs mirror of the
// guard rules so the scaffold's tests run before the TS toolchain lands;
// the TypeScript guard in src/guard.ts carries the same three checks.
import { test } from "node:test";
import assert from "node:assert/strict";

function check(policy, intent, now) {
  if (now >= policy.expiry) return "expired";
  if (!policy.allowlist.map((a) => a.toLowerCase()).includes(intent.to.toLowerCase()))
    return "not_allowlisted";
  if (intent.amount > policy.capLeft) return "over_cap";
  return "ok";
}

const policy = { expiry: 2_000_000_000, allowlist: ["0xABC"], capLeft: 100n };

test("within policy passes", () => {
  assert.equal(check(policy, { to: "0xabc", amount: 50n }, 1_900_000_000), "ok");
});
test("expired session refused", () => {
  assert.equal(check(policy, { to: "0xabc", amount: 1n }, 2_000_000_001), "expired");
});
test("off-allowlist refused", () => {
  assert.equal(check(policy, { to: "0xdef", amount: 1n }, 1_900_000_000), "not_allowlisted");
});
test("over-cap refused", () => {
  assert.equal(check(policy, { to: "0xabc", amount: 101n }, 1_900_000_000), "over_cap");
});
