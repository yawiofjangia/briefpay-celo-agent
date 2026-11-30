// Attribution tests — ERC-8021 Schema 0 suffix must be present and correct.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Attribution } from "ox/erc8021";
import { encodeFunctionData, parseAbi } from "viem";

const CODE = "celo_4cc089217227";
const MARKER = "80218021802180218021802180218021";

const EXPECTED_SUFFIX = Attribution.toDataSuffix({ codes: [CODE] });

function appendAttribution(data) {
  const base = data ?? "0x";
  return `${base}${EXPECTED_SUFFIX.slice(2)}`;
}

test("toDataSuffix produces Schema 0 marker and code", () => {
  assert.ok(EXPECTED_SUFFIX.startsWith("0x"));
  assert.ok(EXPECTED_SUFFIX.toLowerCase().endsWith(MARKER));
  // code ASCII + 1-byte length + schemaId 0x00 + 16-byte marker
  const parsed = Attribution.fromData(EXPECTED_SUFFIX);
  assert.ok(parsed);
  assert.equal(parsed.id, 0);
  assert.deepEqual(parsed.codes, [CODE]);
});

test("built transaction calldata contains the attribution suffix", () => {
  const abi = parseAbi(["function register(string agentURI)"]);
  const callData = encodeFunctionData({
    abi,
    functionName: "register",
    args: [
      "https://raw.githubusercontent.com/yawiofjangia/briefpay-celo-agent/main/agent.json",
    ],
  });
  const tagged = appendAttribution(callData);

  assert.ok(
    tagged.toLowerCase().endsWith(EXPECTED_SUFFIX.slice(2).toLowerCase()),
    "calldata must end with the ERC-8021 suffix",
  );

  const parsed = Attribution.fromData(tagged);
  assert.ok(parsed, "suffix must decode");
  assert.equal(parsed.id, 0);
  assert.ok(parsed.codes.includes(CODE));
});

test("empty calldata still gets a valid tag (tag-only tx)", () => {
  const tagged = appendAttribution("0x");
  const parsed = Attribution.fromData(tagged);
  assert.deepEqual(parsed.codes, [CODE]);
});
