// brief.ts — renders the one-page morning brief for the named user.
// Every figure in the brief must cite the paid call that produced it
// (service, price paid, tx hash) so the brief itself is verifiable.

export interface BriefDatum {
  label: string;
  value: string;
  sourceService: string;
  pricePaid: string;
  txHash: string;
}

export function renderBrief(dateIso: string, data: readonly BriefDatum[]): string {
  const lines = data.map(
    (d) => `- **${d.label}:** ${d.value} _(source: ${d.sourceService}, paid ${d.pricePaid}, tx ${d.txHash})_`,
  );
  return `# Celo morning brief — ${dateIso}\n\n${lines.join("\n")}\n`;
}
