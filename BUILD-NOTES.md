# BriefPay — BUILD-NOTES

Built 2026-11-30 (JST) against `PREP.md` Track 4 judging criteria. Dry-run only; Muse executes live after review.

## What shipped

1. **ERC-8021 attribution** — `src/attribution.ts` + `src/tx.ts` (`sendTaggedTransaction` / `encodeTaggedCall`). Code `celo_4cc089217227`. Unit tests in `test/attribution.test.mjs`. Altana paths use `appCode: celo_4cc089217227` (SDK also prefixes `altana`). x402 settlements: Loops FAQ exception, noted in `src/x402-buy.ts` / `src/tx.ts`.
2. **Altana provisioning** — `src/provision.ts`: policy 0.10 USD₮/day, allowlist USD₮ + Permit2, 7-day expiry, `--dry-run` / `--revoke`. Session meta → `.session.json`, key → `secrets/session.key`.
3. **x402 + brief + audit** — `src/x402-buy.ts`, `src/services.ts`, `src/agent.ts`, `src/brief.ts`, `src/log.ts`. Payment step isolated; dry-run uses free data equivalents with synthetic payment hashes next to policy notes.
4. **ERC-8004** — `agent.json` + `src/register.ts` (`register(agentURI)` with attribution suffix, `--dry-run`).
5. **Live app** — `docs/index.html` (+ `latest-brief.md`, `activity-log.json`).

## Service swaps (data)

| Slot | Intended | Working equivalent used |
| --- | --- | --- |
| CELO price | CMC / B402 paid API | CoinGecko simple price (`X402_CELO_PRICE_URL` override) |
| Corridor FX | Textile RFQ | DefiLlama Celo USD₮ / cNGN / wBRL spot → indicative rates |
| Gas | paid gas oracle | `eth_gasPrice` via forno / `CELO_RPC_URL` |

Live x402: set overrides + fund Altana wallet with USD₮; `fetchWithX402` path is wired.

## Blockers (exact)

1. **USD₮ balance = 0** — event faucet empty (`PREP-LOG.md`). Live x402 payments blocked until Muse tops up USD₮ on the Altana wallet.
2. **No live mainnet txs in this build** — per brief; Muse runs provision / register / brief live.
3. **`createWallet` relay latency** — CELO config also provisions Ethereum (`provisionAlso`). Dry-run skips relay; live provision needs a working Altana relay path (timeout 120s in code).

## Runbook

### 0. Muse pre-flight checklist

- [ ] `../celo-wallet.json` mode 600; address `0x01f2Cc7d920b6062C22Be966A5c93FA5D6AF63C9`
- [ ] CELO balance ≥ ~0.05 for relay/gas (currently 0.25 CELO)
- [ ] USD₮ on the Altana wallet (same address under EIP-7702) for x402 — **currently 0; top up before live brief**
- [ ] `agent.json` already on `main` at the public raw URL (push this commit first)
- [ ] Attribution code in code = `celo_4cc089217227` (matches Loops enrollment)
- [ ] GitHub Pages enabled for `/docs` (Live app URL)
- [ ] Re-run dry-runs below; confirm no private keys in logs/commits

### 1. Provision (Altana wallet + session)

```bash
# dry-run — builds policy, sends nothing
npm run provision -- --dry-run

# live — Muse only
npm run provision
# → writes .session.json + secrets/session.key
# → record grant tx hash + print policy for Loops Track-4 proof
```

### 2. ERC-8004 registration

```bash
npm run register -- --dry-run
# live — Muse only (after agent.json is on GitHub main)
npm run register
# → record agent id + tx; fill Loops form / README
```

### 3. Morning brief

```bash
npm run brief -- --dry-run
# live — needs provisioned session + USD₮
npm run brief
```

### 4. Revoke (one transaction)

```bash
npm run revoke -- --dry-run
npm run revoke
```

### Tests / types

```bash
npm test
npm run typecheck
```

---

## Self-critique round 1 (against PREP.md Track 4 = 25% each)

| Criterion | Score (self) | Notes |
| --- | --- | --- |
| Quality of execution | Medium | Full loop coded + dry-run proven. Live onchain hashes not yet present (intentional). Guard tests cover cap/allowlist/expiry. Failure-theatre (over-cap / off-allowlist revert txs) still needs Muse live demo Day 5. |
| Clear value proposition | High | One sentence in README, brief header, live app, agent.json. Policy printed at provision and next to every payment. |
| Tagged onchain activity | Low→pending | Tag wired and tested; register dry-run estimateGas succeeded with suffix. No counted tx until Muse. |
| Named user + real job | High (honest) | Yongze Jiang; brief is a real daily artifact. Single-user honesty stated; no fabricated traction. |

**Fixes applied after round 1:** centralized tx helper + attribution unit test; audit log writes JSON for the live page; dry-run brief produces dated `briefs/` + `docs/` artifacts; service swaps documented instead of pretending Textile/CMC answered.

## Self-critique round 2

| Criterion | Delta | Action |
| --- | --- | --- |
| Execution | Live-app was missing from submission fields | Added `docs/index.html` consuming brief + audit JSON. |
| Value prop / policy clarity | Allowlist was vague (“x402 contracts”) | Pinned USD₮ + Permit2; `ALLOWLIST_EXTRA` for facilitators discovered at pay time. |
| Traction | Zero hashes | Runbook sequences provision→register→brief so Muse can produce tagged hashes in one sitting; daily brief path ready. |
| Demo legibility | Payment vs policy was easy to miss | Every `appendActivity` line includes `allowlist=…; capLeft=…; expiry=…` beside the payment. |

**Remaining gaps for Muse (not code):** fund USD₮; push + Pages; live provision/register/brief/revoke; paste tx hashes into README + Loops; optional over-cap/off-allowlist revert demo.

## Dry-run outputs (captured 2026-11-30)

### `npm run register -- --dry-run`

- Registry `0x8004A169…432`, agentURI raw GitHub `agent.json`
- Tagged calldata ends with Schema 0 suffix for `celo_4cc089217227`
- `eth_estimateGas → 204722` — no tx sent

### `npm run provision -- --dry-run`

- Prints full policy (0.1 USD₮/day, USD₮+Permit2, 7-day expiry)
- Predicted Altana wallet = owner EOA (EIP-7702)
- Skips relay `createWallet`/`grantSession` — no tx sent

### `npm run brief -- --dry-run`

- Fetched CELO price, corridor indicative rates, gas
- Wrote `briefs/YYYY-MM-DD.md`, `docs/latest-brief.md`, activity log with dry-run payment rows + policy notes

---

## Brief honesty fix (2026-12-01)

Two defects from the first live `npm run brief` run:

1. **`celo_gas` crashed with HTTP 405** — `x402Url` pointed at `https://forno.celo.org`, and Altana `fetchWithX402` treated it as an x402 resource. Forno is plain JSON-RPC and rejects that fetch. **Fix:** mark `celo_gas` as `plainFetch: true` and always read `eth_gasPrice` via the same POST path as dry-run/`fetchFree` (never `fetchWithX402`).
2. **Activity log overstated payments** — CoinGecko / DefiLlama returned HTTP 200 with no 402 challenge, yet the log recorded live “buys” with pseudo hashes `x402:<service>:<timestamp>` and decremented the local daily-cap bookkeeping. **Fix:** settle only when `x-payment-response` is present. Otherwise log `data fetch:<service>`, amount `0 USD₮`, `txHash: null` (“none” in the markdown log), mode `live`, and append `free endpoint — no settlement` to the policy note — **no cap debit**. Brief citations use the same distinction (`x402 settled` vs free note).

Also corrected the two dishonest 2026-12-01 live rows already in `docs/activity-log.json` / `activity-log.md` to the free-fetch shape (cap left restored; no pseudo tx). Dry-run narrative (synthetic hashes + estimated amounts + local cap debit) is unchanged. Tests: `test/settlement.test.mjs` (`npm test` now loads TS via `tsx`).
