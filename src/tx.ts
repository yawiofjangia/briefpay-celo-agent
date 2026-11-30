/**
 * Central transaction sender — EVERY counted tx goes through here so the
 * ERC-8021 attribution suffix cannot be omitted.
 *
 * Exception (Loops FAQ): x402 settlement transactions are attributed via the
 * registered PayTo address, not calldata tags. BriefPay is an x402 buyer; we
 * do not send settlement txs ourselves. Altana `fetchWithX402` signs payment
 * authorizations off-chain; facilitator settlement is outside this helper.
 * See comments in src/x402-buy.ts.
 */
import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  http,
  type Account,
  type Address,
  type Chain,
  type Hex,
  type Transport,
  type WalletClient,
  type Abi,
} from "viem";
import { celo } from "viem/chains";
import { ATTRIBUTION_SUFFIX, assertAttributionPresent } from "./attribution.js";
import { CELO_RPC_URL_DEFAULT } from "./constants.js";

export type TaggedTxRequest = {
  to: Address;
  data?: Hex;
  value?: bigint;
};

export function appendAttribution(data: Hex | undefined): Hex {
  const base = (data ?? "0x") as Hex;
  const combined = `${base}${ATTRIBUTION_SUFFIX.slice(2)}` as Hex;
  assertAttributionPresent(combined);
  return combined;
}

/** Build calldata for a contract write, then append the attribution suffix. */
export function encodeTaggedCall(params: {
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
}): Hex {
  const data = encodeFunctionData({
    abi: params.abi,
    functionName: params.functionName,
    args: params.args as never,
  });
  return appendAttribution(data);
}

export function rpcUrl(): string {
  return process.env.CELO_RPC_URL ?? CELO_RPC_URL_DEFAULT;
}

export function makePublicClient() {
  return createPublicClient({
    chain: celo,
    transport: http(rpcUrl()),
  });
}

export function makeWalletClient(account: Account): WalletClient<
  Transport,
  Chain,
  Account
> {
  return createWalletClient({
    account,
    chain: celo,
    transport: http(rpcUrl()),
    // viem also accepts client-level dataSuffix; we still append explicitly
    // in sendTaggedTransaction so every path is covered.
  });
}

/**
 * The ONLY approved way to send a counted mainnet transaction from this repo.
 * Always appends ERC-8021 Schema 0 suffix for celo_4cc089217227.
 */
export async function sendTaggedTransaction(
  walletClient: WalletClient<Transport, Chain, Account>,
  req: TaggedTxRequest,
): Promise<Hex> {
  const data = appendAttribution(req.data);
  const hash = await walletClient.sendTransaction({
    to: req.to,
    data,
    value: req.value ?? 0n,
    chain: celo,
    account: walletClient.account!,
    dataSuffix: ATTRIBUTION_SUFFIX,
  });
  return hash;
}

/**
 * Simulate (eth_call) a tagged call — useful in dry-run to verify calldata
 * shape without broadcasting.
 */
export async function simulateTaggedCall(
  req: TaggedTxRequest & { from: Address },
): Promise<{ data: Hex; gas: bigint }> {
  const client = makePublicClient();
  const data = appendAttribution(req.data);
  const gas = await client.estimateGas({
    account: req.from,
    to: req.to,
    data,
    value: req.value ?? 0n,
  });
  return { data, gas };
}
