// Statistiques recalculées sur les feuilles archivées (GET /api/matches?vue=course) :
// totaux, ratios et duos, pour l'Effectif et la fiche joueur. Rien n'est stocké.
import type { CourseData, CourseMatch } from '../../../shared/course';

export interface ArchivePlayer {
  index: number;
  gamertag: string;
  memberId: number | null;
  matchesPlayed: number;
  goals: number;
  assists: number;
  combined: number;
  wins: number;
  winPct: number | null;
  passPct: number | null;
  shotPct: number | null;
  shots: number;
  controlled: number;
  /** Ses matchs, du plus récent au plus ancien. */
  played: CourseMatch[];
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n * 100) / d) : null);

export function archivePlayers(data: CourseData): ArchivePlayer[] {
  const rows = data.players.map((p, index) => ({
    index, gamertag: p.gamertag, memberId: p.memberId, matchesPlayed: 0, goals: 0, assists: 0, wins: 0, pa: 0, pm: 0, shots: 0, controlled: 0, played: [] as CourseMatch[],
  }));
  for (const m of data.matches) {
    for (const [i, g, a, pa, pm, sh] of m.lines) {
      const r = rows[i];
      r.matchesPlayed++; r.goals += g; r.assists += a; r.pa += pa; r.pm += pm; r.shots += sh;
      if (m.result === 'win') r.wins++;
      if (m.controller === i) r.controlled++;
      r.played.push(m);
    }
  }
  return rows.map(({ pa, pm, ...r }) => ({
    ...r, combined: r.goals + r.assists, winPct: pct(r.wins, r.matchesPlayed), passPct: pct(pm, pa), shotPct: pct(r.goals, r.shots), played: r.played.reverse(),
  }));
}

/** Ses coéquipiers les plus fréquents et le % de victoires ensemble. */
export function partners(data: CourseData, index: number) {
  const together = new Map<number, { n: number; w: number }>();
  for (const m of data.matches) {
    if (!m.lines.some((l) => l[0] === index)) continue;
    for (const [j] of m.lines) {
      if (j === index) continue;
      const t = together.get(j) ?? { n: 0, w: 0 };
      t.n++; if (m.result === 'win') t.w++;
      together.set(j, t);
    }
  }
  return [...together.entries()].map(([j, t]) => ({ player: data.players[j], ...t })).sort((a, b) => b.n - a.n);
}

/** Sa ligne de feuille dans un match (buts, passes D.). */
export const lineOf = (m: CourseMatch, index: number) => m.lines.find((l) => l[0] === index);
