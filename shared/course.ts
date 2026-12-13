// Course au classement (/club/course) : la saison match par match, en données compactes.

import type { MatchResult, MatchType } from './types.js';

/** [index du joueur dans `players`, buts, passes D., passes tentées, passes réussies, tirs] */
export type CourseLine = [number, number, number, number, number, number];

export interface CourseMatch {
  id: number;
  playedAt: string;
  opponent: string;
  goalsFor: number;
  goalsAgainst: number;
  result: MatchResult;
  type: MatchType;
  opponentQuit: boolean;
  /** Index (dans `players`) du joueur qui contrôlait toute l'équipe, -1 si personne. */
  controller: number;
  lines: CourseLine[];
}

export interface CourseData {
  /** Joueurs apparus sur une feuille de match, dans l'ordre d'apparition. memberId : leur fiche, s'il en ont une. */
  players: { gamertag: string; memberId: number | null }[];
  /** Du plus ancien au plus récent. */
  matches: CourseMatch[];
}

/** Secondes jouées sur un match complet (EA compte ~5 500 s, prolongations comprises). */
export const FULL_MATCH_SECONDS = 5500;

/**
 * Le joueur qui contrôlait toute l'équipe (rôle « Tout »), repéré à ses passes tentées.
 *
 * EA ne le dit nulle part, mais celui qui contrôle joue aussi les bots : il tente 60 à 130 passes
 * par match, quand un joueur seul en tente 15 à 35. On retient le meilleur passeur s'il dépasse
 * 40 passes ramenées à un match complet et en fait au moins 1,4 fois plus que le deuxième.
 * `secondsPlayed` (le plus long temps de jeu du match) ramène les matchs abandonnés à 90 minutes.
 *
 * Renvoie l'index du contrôleur dans `players`, ou -1.
 */
export function teamController(players: readonly { passAttempts: number }[], secondsPlayed: number | null): number {
  if (players.length === 0) return -1;
  const scale = secondsPlayed && secondsPlayed > 600 ? FULL_MATCH_SECONDS / Math.min(FULL_MATCH_SECONDS, secondsPlayed) : 1;
  const ranked = players.map((p, i) => ({ i, pa: (p.passAttempts || 0) * scale })).sort((a, b) => b.pa - a.pa);
  const [top, second] = ranked;
  return top.pa >= 40 && (!second || top.pa >= 1.4 * second.pa) ? top.i : -1;
}
