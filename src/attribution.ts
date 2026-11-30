// ERC-8021 Schema 0 attribution — Loops code celo_4cc089217227.
import { Attribution } from "ox/erc8021";
import type { Hex } from "viem";
import { ATTRIBUTION_CODE } from "./constants.js";

/** Canonical calldata suffix for every counted BriefPay transaction. */
export const ATTRIBUTION_SUFFIX: Hex = Attribution.toDataSuffix({
  codes: [ATTRIBUTION_CODE],
});

/** Decode attribution from calldata (or a full tx input). */
export function parseAttributionFromData(data: Hex) {
  return Attribution.fromData(data);
}

/** Assert the Loops code is present in calldata. */
export function assertAttributionPresent(data: Hex): void {
  const parsed = Attribution.fromData(data);
  if (!parsed || !("codes" in parsed) || !parsed.codes?.includes(ATTRIBUTION_CODE)) {
    throw new Error(
      `ERC-8021 attribution missing or wrong; expected code ${ATTRIBUTION_CODE}`,
    );
  }
}
