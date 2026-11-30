/** Shared CLI helpers. */
export function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

export function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1]!.startsWith("-")) {
    return process.argv[i + 1];
  }
  const pref = `${name}=`;
  const hit = process.argv.find((a) => a.startsWith(pref));
  return hit ? hit.slice(pref.length) : undefined;
}
