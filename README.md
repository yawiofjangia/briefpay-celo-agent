# BriefPay — a capped research agent that pays its own way

Entry for the Celo **Agents Open for Business** hackathon (Loops House), **Track 4: Altana Smart Agentic Wallets**. Submissions close Mon 7 Dec, 09:00 GMT.

**Value proposition in one sentence:** An agent that can pay for its own research, but can never spend more than 0.10 USD₮ a day, never touch a contract its owner didn't allow, and can be cut off in one transaction.

## The job

Named user: **Yongze Jiang (John / qingshanfeihu)**, a solo operator who needs a short, verified morning brief on Celo corridor rates and CELO market conditions.

Every morning the agent:

1. Acts from a non-custodial **Altana smart agentic wallet** on Celo mainnet under a **session key** its owner granted: spend cap 0.10 USD₮/day, contract allowlist (USD₮ + Permit2 / x402 rail), 7-day expiry — enforced onchain by the Altana Keystore, revocable in one transaction.
2. Pays per request over **x402** inside that cap for 2–3 data services, checking the remaining cap in a local guard before every payment.
3. Compiles a one-page brief (CELO price, indicative USD₮ → cNGN / USD₮ → wBRL corridor rates, gas conditions), each figure sourced to the paid call that produced it.
4. Logs every payment next to the policy line that allowed it, with tagged transaction hashes.

The agent holds only the session key — never the owner's admin key. Over-cap and off-allowlist attempts revert onchain; the demo shows both, plus a one-transaction revoke.

## Identity & attribution

- Agent metadata: [`agent.json`](./agent.json) (ERC-8004 registration-v1) — registered via `npm run register` on Identity Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`.
- Every counted transaction carries ERC-8021 Schema 0 code **`celo_4cc089217227`** via the central helper in `src/tx.ts` (and Altana `appCode` for session txs). x402 settlements are the Loops FAQ exception (PayTo attribution).
- Network: Celo mainnet, chain ID 42220.

## Live app

Static page (latest brief + payment↔policy audit log):

- GitHub Pages target: `docs/` → after Pages is enabled, `https://yawiofjangia.github.io/briefpay-celo-agent/`
- Local preview: open `docs/index.html` after a dry-run brief.

## How to run

Prerequisites: Node.js 22+. Project keypair at `../celo-wallet.json` (or `CELO_KEYPAIR_PATH`). **Do not commit keys.**

```bash
npm install
cp .env.example .env          # optional overrides
npm test                      # guard + attribution + policy tests
npm run typecheck

npm run provision -- --dry-run
npm run register  -- --dry-run
npm run brief     -- --dry-run
npm run revoke    -- --dry-run   # after a live provision
```

Live commands (Muse only, after review — needs CELO for gas/relay fees; USD₮ on the Altana wallet for x402):

```bash
npm run provision
npm run register
npm run brief
npm run revoke
```

Briefs land in `briefs/` and `docs/latest-brief.md`; the public activity log is `activity-log.md` + `docs/activity-log.json`.

Full runbook + self-critique: [`BUILD-NOTES.md`](./BUILD-NOTES.md).

## Layout

- `src/tx.ts` — **only** path that sends counted txs (always appends ERC-8021 suffix)
- `src/attribution.ts` / `src/constants.ts` — tag + chain constants
- `src/provision.ts` — owner-side Altana wallet + session grant / revoke
- `src/register.ts` — ERC-8004 `register(agentURI)`
- `src/guard.ts` — pre-flight policy checks before every payment
- `src/x402-buy.ts` — isolated x402 payment step (+ dry-run)
- `src/services.ts` — data services + free fallbacks (documented swaps)
- `src/agent.ts` / `src/brief.ts` / `src/log.ts` — daily loop, brief, audit log
- `docs/` — live-app surface
- `test/` — unit tests

## License

MIT — see `LICENSE`.
