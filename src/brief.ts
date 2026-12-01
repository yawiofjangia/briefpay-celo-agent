// brief.ts — renders the one-page morning brief for the named user.
// Every figure cites whether it settled onchain or was a free fetch.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { citeBriefPayment } from "./settlement.js";

export interface BriefDatum {
  label: string;
  value: string;
  sourceService: string;
  pricePaid: string;
  /** Real settlement hash, dry-run synthetic hash, or null when free (no settlement). */
  txHash: string | null;
  /** True only when a live x402 payment response header was present. */
  settled: boolean;
}

export function renderBrief(dateIso: string, data: readonly BriefDatum[]): string {
  const lines = data.map(
    (d) =>
      `- **${d.label}:** ${d.value} _(source: ${d.sourceService}, ${citeBriefPayment(d)})_`,
  );
  return [
    `# Celo morning brief — ${dateIso}`,
    ``,
    `Named user: **Yongze Jiang** (John / qingshanfeihu)`,
    ``,
    `Value prop: an agent that pays for its own research, but never more than **0.10 USD₮/day**, never outside the allowlist, cut off in one transaction.`,
    ``,
    `## Figures`,
    ``,
    ...lines,
    ``,
    `## Policy`,
    ``,
    `- Cap: 0.10 USD₮ / day (onchain Altana session)`,
    `- Allowlist: USD₮ + Permit2 (x402 rail)`,
    `- Expiry: 7 days from grant; revocable in one tx`,
    ``,
  ].join("\n");
}

export function renderBriefHtml(dateIso: string, data: readonly BriefDatum[]): string {
  const items = data
    .map((d) => {
      const cite = citeBriefPayment(d);
      return (
        `<li><strong>${escapeHtml(d.label)}:</strong> ${escapeHtml(d.value)}` +
        `<span class="src"> — ${escapeHtml(d.sourceService)}, ${escapeHtml(cite)}</span></li>`
      );
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>BriefPay — ${escapeHtml(dateIso)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<style>
  :root { --ink:#1a1f16; --muted:#5c664f; --paper:#f3efe4; --accent:#2f6b4f; --line:#d5ceb8; }
  body { margin:0; font-family:"IBM Plex Sans", "Source Sans 3", system-ui, sans-serif;
    background: radial-gradient(1200px 600px at 10% -10%, #e7f0e4, transparent),
                linear-gradient(165deg, #f7f3e8, #e8e2d2 60%, #dfe8df);
    color:var(--ink); min-height:100vh; }
  main { max-width: 42rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
  h1 { font-family: "Fraunces", "Iowan Old Style", Georgia, serif; font-weight: 600;
    font-size: clamp(1.8rem, 4vw, 2.4rem); letter-spacing: -0.02em; margin: 0 0 .4rem; }
  .brand { font-size: .85rem; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 600; }
  .lede { color: var(--muted); margin: 0 0 1.5rem; line-height: 1.45; }
  ul { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--line); }
  li { padding: 1rem 0; border-bottom: 1px solid var(--line); line-height: 1.45; }
  .src { display:block; margin-top:.35rem; color:var(--muted); font-size:.85rem; }
  code { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: .8em; word-break: break-all; }
</style>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Mono&display=swap" rel="stylesheet"/>
</head>
<body>
<main>
  <div class="brand">BriefPay</div>
  <h1>Celo morning brief</h1>
  <p class="lede">${escapeHtml(dateIso)} · for Yongze Jiang · paid under a 0.10 USD₮/day Altana session</p>
  <ul>${items}</ul>
</main>
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function writeBriefArtifacts(
  dateIso: string,
  data: readonly BriefDatum[],
): { mdPath: string; htmlPath: string; docsMd: string } {
  const md = renderBrief(dateIso, data);
  const html = renderBriefHtml(dateIso, data);
  const day = dateIso.slice(0, 10);
  const mdPath = resolve(`./briefs/${day}.md`);
  const htmlPath = resolve(`./briefs/${day}.html`);
  const docsMd = resolve(`./docs/latest-brief.md`);
  const docsHtml = resolve(`./docs/latest-brief.html`);
  mkdirSync(dirname(mdPath), { recursive: true });
  mkdirSync(dirname(docsMd), { recursive: true });
  writeFileSync(mdPath, md);
  writeFileSync(htmlPath, html);
  writeFileSync(docsMd, md);
  writeFileSync(docsHtml, html);
  return { mdPath, htmlPath, docsMd };
}
