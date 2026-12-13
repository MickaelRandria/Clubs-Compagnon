import { useMemo } from 'react';
import { useCourse } from '../../api/queries';

/**
 * Part des matchs où chaque joueur contrôlait toute l'équipe (rôle « Tout »), par pseudo.
 * Calculée sur les feuilles archivées (shared/course.ts) ; vide tant qu'elles chargent.
 */
export function useControlShare(): Map<string, number> {
  const course = useCourse();
  return useMemo(() => {
    const map = new Map<string, number>();
    const data = course.data;
    if (!data) return map;
    const played = new Array(data.players.length).fill(0), ctrl = new Array(data.players.length).fill(0);
    for (const m of data.matches) {
      for (const [i] of m.lines) played[i]++;
      if (m.controller >= 0) ctrl[m.controller]++;
    }
    data.players.forEach((p, i) => { if (played[i] >= 10) map.set(p.gamertag, ctrl[i] / played[i]); });
    return map;
  }, [course.data]);
}
