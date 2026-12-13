// What changed between two copies of src/data/precincts.json, in words for a pull request, and whether the County has published a
// newer precincts layer than the one in use. Pure, so tools/test-map-updates.ts runs it on made-up data.
import type { PrecinctData } from '../../src/lib/precincts.ts';

/** One line per change, in a stable order; none when only the fetch date differs. */
export function precinctChanges(before: PrecinctData, after: PrecinctData): string[] {
  const lines: string[] = [];
  const old = new Map(before.precincts.map((p) => [p.id, p]));
  const now = new Map(after.precincts.map((p) => [p.id, p]));
  const label = (p: { name: string; number: number; id: string }) => `${p.name} (${p.number}, County code ${p.id})`;
  for (const p of after.precincts) if (!old.has(p.id)) lines.push(`Added: ${label(p)}, CD${p.cd}`);
  for (const p of before.precincts) if (!now.has(p.id)) lines.push(`Removed: ${label(p)}`);
  for (const p of after.precincts) {
    const was = old.get(p.id);
    if (!was) continue;
    if (was.name !== p.name || was.number !== p.number) lines.push(`Renamed: ${label(was)} is now ${p.name} (${p.number})`);
    if (was.cd !== p.cd) lines.push(`Congressional district: ${label(p)} moved from CD${was.cd} to CD${p.cd}`);
    if (was.supervisor !== p.supervisor) {
      lines.push(`Supervisor district: ${label(p)} moved from ${was.supervisor} to ${p.supervisor}`);
    }
    if (was.voters !== p.voters)
      lines.push(`Voters: ${label(p)} ${p.voters ? 'now has registered voters' : 'no longer has registered voters'}`);
    if (JSON.stringify(was.geometry) !== JSON.stringify(p.geometry)) lines.push(`Boundary changed: ${label(p)}`);
  }
  if (JSON.stringify(before.ld8) !== JSON.stringify(after.ld8)) lines.push("LD8's outline changed (from the Census)");
  return lines;
}

/**
 * Voting-precinct layers in the County's services list newer than the one in use: their names start with a later year, like
 * "Maricopa_County_Voting_Precincts_(2030_)". Takes the list's service names.
 */
export function newerPrecinctLayers(names: readonly string[], current: string): string[] {
  const year = (name: string): number | null => {
    const m = name.match(/^Maricopa_County_Voting_Precincts_\((\d{4})[-_)]/);
    return m?.[1] ? Number(m[1]) : null;
  };
  const inUse = year(current);
  if (inUse === null) throw new Error(`can't read a year from the layer in use, ${current}`);
  return names.filter((name) => (year(name) ?? 0) > inUse).sort();
}
