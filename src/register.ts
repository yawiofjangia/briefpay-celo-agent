// register.ts — ERC-8004 identity registration on Celo mainnet.
// Calls register(agentURI) on 0x8004A169… with the ERC-8021 attribution suffix.
import { pathToFileURL } from "node:url";
import { parseAbi, decodeEventLog } from "viem";
import { hasFlag, argValue } from "./cli.js";
import {
  AGENT_URI_DEFAULT,
  ATTRIBUTION_CODE,
  ERC8004_REGISTRY,
  OWNER_ADDRESS,
} from "./constants.js";
import {
  encodeTaggedCall,
  makePublicClient,
  makeWalletClient,
  sendTaggedTransaction,
  simulateTaggedCall,
} from "./tx.js";
import { loadProjectKeypair } from "./wallet.js";

const registryAbi = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
]);

async function main(): Promise<void> {
  const dryRun = hasFlag("--dry-run");
  const agentURI = argValue("--uri") ?? process.env.AGENT_URI ?? AGENT_URI_DEFAULT;
  const owner = loadProjectKeypair();
  const publicClient = makePublicClient();

  console.log("ERC-8004 registration");
  console.log("---------------------");
  console.log(`Registry:  ${ERC8004_REGISTRY}`);
  console.log(`AgentURI:  ${agentURI}`);
  console.log(`Owner:     ${owner.address}`);
  console.log(`Tag code:  ${ATTRIBUTION_CODE}`);
  console.log(`Dry-run:   ${dryRun}`);

  const data = encodeTaggedCall({
    abi: registryAbi,
    functionName: "register",
    args: [agentURI],
  });
  console.log(`\nTagged calldata length: ${data.length} hex chars`);
  console.log(`Calldata ends with attribution: ${data.slice(-72)}`);

  if (dryRun) {
    try {
      const sim = await simulateTaggedCall({
        from: OWNER_ADDRESS,
        to: ERC8004_REGISTRY,
        data,
      });
      console.log(`[dry-run] eth_estimateGas → ${sim.gas.toString()} gas`);
    } catch (err) {
      console.log(
        `[dry-run] estimateGas failed (wallet may already be registered, or RPC quirk): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
    console.log("[dry-run] No transaction sent.");
    console.log("Live: npm run register   (omit --dry-run)");
    return;
  }

  const walletClient = makeWalletClient(owner.account);
  const hash = await sendTaggedTransaction(walletClient, {
    to: ERC8004_REGISTRY,
    data,
  });
  console.log(`tx hash: ${hash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  console.log(`status:  ${receipt.status}  block: ${receipt.blockNumber}`);

  let agentId: bigint | undefined;
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({
        abi: registryAbi,
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName === "Registered") {
        agentId = decoded.args.agentId as bigint;
        break;
      }
    } catch {
      // not our event
    }
  }

  if (agentId === undefined) {
    // Fallback: some deployments return agentId from the call; try Transfer topic.
    console.log("Registered event not found in receipt — check explorer manually.");
  } else {
    const uri = await publicClient.readContract({
      address: ERC8004_REGISTRY,
      abi: registryAbi,
      functionName: "tokenURI",
      args: [agentId],
    });
    const tokenOwner = await publicClient.readContract({
      address: ERC8004_REGISTRY,
      abi: registryAbi,
      functionName: "ownerOf",
      args: [agentId],
    });
    console.log(`\nOn-chain agent id: ${agentId.toString()}`);
    console.log(`tokenURI:          ${uri}`);
    console.log(`ownerOf:           ${tokenOwner}`);
    console.log(
      `8004scan (expected): https://www.8004scan.io/agents/celo/${agentId.toString()}`,
    );
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  await main();
}
