// Settlement honesty — live free endpoints must not look like paid buys.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FREE_ENDPOINT_NOTE,
  activityAction,
  citeBriefPayment,
  classifyLiveFetch,
  paymentResponseFromHeaders,
  sourceServiceLabel,
} from "../src/settlement.ts";
import { formatEntry } from "../src/log.ts";
import { renderBrief } from "../src/brief.ts";

function headers(map) {
  return {
    get(name) {
      const key = Object.keys(map).find((k) => k.toLowerCase() === name.toLowerCase());
      return key != null ? map[key] : null;
    },
  };
}

test("paymentResponseFromHeaders reads either casing", () => {
  assert.equal(
    paymentResponseFromHeaders(headers({ "X-PAYMENT-RESPONSE": "0xabc" })),
    "0xabc",
  );
  assert.equal(
    paymentResponseFromHeaders(headers({ "x-payment-response": "0xdef" })),
    "0xdef",
  );
  assert.equal(paymentResponseFromHeaders(headers({})), null);
});

test("classifyLiveFetch: settled only when payment response exists", () => {
  assert.deepEqual(classifyLiveFetch(headers({ "x-payment-response": "0xpay" })), {
    kind: "settled",
    txHash: "0xpay",
  });
  assert.deepEqual(classifyLiveFetch(headers({ "x-request-id": "r1" })), {
    kind: "free",
    txHash: null,
  });
  assert.deepEqual(classifyLiveFetch(headers({})), {
    kind: "free",
    txHash: null,
  });
});

test("activityAction distinguishes buy vs data fetch", () => {
  assert.equal(activityAction("celo_price", { dryRun: true, settled: false }), "x402 buy:celo_price");
  assert.equal(activityAction("celo_price", { dryRun: false, settled: true }), "x402 buy:celo_price");
  assert.equal(
    activityAction("celo_price", { dryRun: false, settled: false }),
    "data fetch:celo_price",
  );
  assert.equal(
    activityAction("celo_gas", { dryRun: false, settled: false }),
    "data fetch:celo_gas",
  );
});

test("sourceServiceLabel and citeBriefPayment are honest for free vs settled", () => {
  assert.match(
    sourceServiceLabel("corridor_fx", { dryRun: false, settled: false }),
    /free endpoint/,
  );
  assert.match(
    sourceServiceLabel("corridor_fx", { dryRun: false, settled: true }),
    /x402 settled/,
  );
  assert.equal(
    citeBriefPayment({ settled: true, pricePaid: "0.01 USD₮", txHash: "0xreal" }),
    "paid 0.01 USD₮, tx 0xreal",
  );
  assert.equal(
    citeBriefPayment({ settled: false, pricePaid: "0 USD₮", txHash: null }),
    `paid 0 — ${FREE_ENDPOINT_NOTE}`,
  );
  assert.equal(
    citeBriefPayment({
      settled: false,
      pricePaid: "0.01 USD₮",
      txHash: "dry-run:x402:celo_price:1",
    }),
    "paid 0.01 USD₮, tx dry-run:x402:celo_price:1",
  );
});

test("formatEntry renders null txHash as none", () => {
  const line = formatEntry({
    atIso: "2026-12-01T00:00:00.000Z",
    action: "data fetch:celo_gas",
    amount: "0 USD₮",
    policyNote: `allowlist=0xabc; ${FREE_ENDPOINT_NOTE}`,
    txHash: null,
    mode: "live",
  });
  assert.match(line, /\| none \|$/);
  assert.match(line, /data fetch:celo_gas/);
  assert.doesNotMatch(line, /x402:celo_gas:/);
});

test("renderBrief marks free figures without a payment claim", () => {
  const md = renderBrief("2026-12-01T00:00:00.000Z", [
    {
      label: "CELO / USD",
      value: "$0.05",
      sourceService: sourceServiceLabel("celo_price", { dryRun: false, settled: false }),
      pricePaid: "0 USD₮",
      txHash: null,
      settled: false,
    },
    {
      label: "Celo gas price",
      value: "25 gwei",
      sourceService: sourceServiceLabel("celo_gas", { dryRun: false, settled: false }),
      pricePaid: "0 USD₮",
      txHash: null,
      settled: false,
    },
  ]);
  assert.match(md, /free endpoint — no settlement/);
  assert.doesNotMatch(md, /x402:celo_price:/);
  assert.doesNotMatch(md, /paid 0\.01/);
});

test("pseudo x402:service:timestamp must not be treated as settlement proof", () => {
  // Header-less 200s classify as free — callers must not invent
  // `x402:celo_price:<ts>` as a stand-in settlement hash.
  const live = classifyLiveFetch(headers({ "x-request-id": "1796089445" }));
  assert.equal(live.kind, "free");
  assert.equal(live.txHash, null);
});
