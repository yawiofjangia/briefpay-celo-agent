# BriefPay — a capped research agent that pays its own way

Entry for the Celo **Agents Open for Business** hackathon (Loops House), **Track 4: Altana Smart Agentic Wallets**. Submissions close Mon 7 Dec, 09:00 GMT.

**Value proposition in one sentence:** An agent that can pay for its own research, but can never spend more than 0.10 USD₮ a day, never touch a contract its owner didn't allow, and can be cut off in one transaction.

## The job

Named user: **Yongze Jiang (John / qingshanfeihu)**, a solo operator who needs a short, verified morning brief on Celo corridor rates and CELO market conditions.

Every morning the agent:

1. Acts from a non-custodial **Altana smart agentic wallet** on Celo mainnet under a **session key** its owner granted: spend cap 0.10 USD₮/day, contract allowlist (USD₮ + Celo x402 / buy service contracts), 7-day expiry — enforced onchain by the Altana Keystore, revocable in one transaction.
2. Pays per request over **x402** inside that cap for 2–3 data services, checking the remaining cap in a local guard before every payment.
3. Compiles a one-page brief (CELO price, Textile FX indicative USD₮ → cNGN / USD₮ → wBRL rates, gas conditions), each figure sourced to the paid call that produced it.
4. Logs every payment next to the policy line that allowed it, with tagged transaction hashes.

The agent holds only the session key — never the owner's admin key. Over-cap and off-allowlist attempts revert onchain; the demo shows both, plus a one-transaction revoke.

## Identity & attribution

- Agent registered on **ERC-8004** (required in every track) — agent ID and 8004scan link to be added after registration.
- Every counted transaction carries the hackathon **attribution tag** (ERC-8021), wired in before the first transaction.
- Network: Celo mainnet, chain ID 42220.

## How to run

Prerequisites: Node.js 22+, a Celo mainnet wallet funded with a small amount of CELO / USD₮ (hackathon faucets: CELO code `PM2M4C`, USD₮ code `QXO4ND` on app.faucetdrops.io).

```bash
npm install
cp .env.example .env   # fill in locally — never commit a real key
npm run provision      # owner side: create Altana wallet + grant session (cap / allowlist / expiry)
npm run brief          # agent side: guard check -> paid x402 calls -> compile today's brief
npm test               # guard unit tests (cap / allowlist / expiry)
```

Briefs land in `briefs/`, the public activity log in `activity-log.md`.

## Layout

- `src/provision.ts` — owner-side wallet + session grant
- `src/guard.ts` — pre-flight policy checks before every payment
- `src/agent.ts` — the daily run loop
- `src/brief.ts` — brief rendering
- `src/log.ts` — public activity log
- `test/` — guard tests

## Status

Scaffold (29 Nov). Build plan and judging-criteria mapping: see `../PREP.md` in the parent project folder.

## License

MIT — see `LICENSE`.
