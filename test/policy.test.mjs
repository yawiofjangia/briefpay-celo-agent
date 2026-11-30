// Policy + guard integration smoke (mirrors src/policy.ts + src/guard.ts).
import { test } from "node:test";
import assert from "node:assert/strict";

const USDT_DECIMALS = 6;
const DAILY_CAP = 100_000n; // 0.10 USD₮

function formatUsdt(smallest) {
  const whole = smallest / 10n ** BigInt(USDT_DECIMALS);
  const frac = (smallest % 10n ** BigInt(USDT_DECIMALS))
    .toString()
    .padStart(USDT_DECIMALS, "0")
    .replace(/0+$/, "");
  return frac.length ? `${whole}.${frac} USD₮` : `${whole} USD₮`;
}

function check(policy, intent, now) {
  if (now >= policy.expiry) return "expired";
  if (!policy.allowlist.map((a) => a.toLowerCase()).includes(intent.to.toLowerCase()))
    return "not_allowlisted";
  if (intent.amount > policy.capLeft) return "over_cap";
  return "ok";
}

test("0.10 USD₮ formats correctly", () => {
  assert.equal(formatUsdt(DAILY_CAP), "0.1 USD₮");
});

test("three micro-payments stay under daily cap", () => {
  const costs = [10_000n, 15_000n, 5_000n];
  let left = DAILY_CAP;
  const allow = ["0x000000000022D473030F116dDEE9F6B43aC78BA3"];
  const expiry = 2_000_000_000;
  for (const amount of costs) {
    assert.equal(
      check({ expiry, allowlist: allow, capLeft: left }, { to: allow[0], amount }, 1_900_000_000),
      "ok",
    );
    left -= amount;
  }
  assert.equal(left, 70_000n);
  assert.equal(formatUsdt(left), "0.07 USD₮");
});

test("fourth payment that blows the rest of the cap is refused", () => {
  const allow = ["0xABC"];
  assert.equal(
    check(
      { expiry: 2_000_000_000, allowlist: allow, capLeft: 1_000n },
      { to: "0xabc", amount: 1_001n },
      1_900_000_000,
    ),
    "over_cap",
  );
});
