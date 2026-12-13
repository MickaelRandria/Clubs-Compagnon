import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Member, Position } from '../../shared/types';
import { useCourse, useMembers } from '../api/queries';
import { archivePlayers, type ArchivePlayer } from '../components/tribune/archiveStats';
import { Band, Chips, RaceLink, RoleBadge } from '../components/tribune/bits';
import { useControlShare } from '../components/tribune/useControl';
import { DataGate } from '../components/ui/DataGate';
import { Skeleton } from '../components/ui/Skeleton';
import { frNum } from '../lib/format';
import { usePageTitle } from '../lib/hooks';
import { POS_LABEL } from '../lib/labels';

type Scope = 'club' | 'archives';
type SortKey = 'goals' | 'assists' | 'combined' | 'matchesPlayed' | 'winPct' | 'passPct' | 'avgRating' | 'ovr' | 'motm';
const SORTS: { key: SortKey; label: string; unit: string; archives: boolean }[] = [
  { key: 'goals', label: 'Buts', unit: 'Buts', archives: true },
  { key: 'assists', label: 'Passes D.', unit: 'Passes D.', archives: true },
  { key: 'combined', label: 'Buts + PD', unit: 'Buts + PD', archives: true },
  { key: 'matchesPlayed', label: 'Matchs', unit: 'Matchs', archives: true },
  { key: 'winPct', label: 'Victoires %', unit: 'Victoires', archives: true },
  { key: 'passPct', label: 'Passes %', unit: 'Passes', archives: true },
  { key: 'avgRating', label: 'Note', unit: 'Note', archives: false },
  { key: 'ovr', label: 'Général', unit: 'Général', archives: false },
  { key: 'motm', label: 'Joueur du match', unit: 'Homme du match', archives: false },
];
const POSITIONS: [string, string, Position | null][] = [['tous', 'Tous', null], ['att', 'Attaquants', 'FW'], ['mil', 'Milieux', 'MF'], ['def', 'Défenseurs', 'DF'], ['gk', 'Gardiens', 'GK']];

interface Row { id: number | null; gamertag: string; position: Position | null; matchesPlayed: number; values: Partial<Record<SortKey, number | null>> }

const fromMember = (m: Member): Row => ({
  id: m.id, gamertag: m.gamertag, position: m.position, matchesPlayed: m.matchesPlayed,
  values: { goals: m.goals, assists: m.assists, combined: m.goals + m.assists, matchesPlayed: m.matchesPlayed, winPct: m.winPct, passPct: m.passPct, avgRating: m.avgRating, ovr: m.ovr, motm: m.motm },
});
const fromArchive = (a: ArchivePlayer, members: Member[]): Row => {
  const m = members.find((x) => x.gamertag === a.gamertag);
  return {
    id: m?.id ?? a.memberId, gamertag: a.gamertag, position: m?.position ?? null, matchesPlayed: a.matchesPlayed,
    values: { goals: a.goals, assists: a.assists, combined: a.combined, matchesPlayed: a.matchesPlayed, winPct: a.winPct, passPct: a.passPct },
  };
};
const show = (key: SortKey, v: number | null | undefined) => (v == null ? '—' : key === 'avgRating' ? frNum(v, 1) : key === 'winPct' || key === 'passPct' ? `${v} %` : String(v));

/** Effectif « tribune » : recherche, club EA ou archives, poste, tri, puis les joueurs en bandes. */
export function PlayersView() {
  usePageTitle('Effectif');
  const members = useMembers();
  const course = useCourse();
  const control = useControlShare();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const scope: Scope = params.get('vue') === 'archives' ? 'archives' : 'club';
  const pos = POSITIONS.find((p) => p[0] === params.get('poste')) ?? POSITIONS[0];
  const wanted = SORTS.find((s) => s.key === params.get('tri')) ?? SORTS[0];
  const sort = scope === 'archives' && !wanted.archives ? SORTS[0] : wanted;
  const setParam = (name: string, value: string, fallback: string) =>
    setParams((prev) => { const next = new URLSearchParams(prev); if (value === fallback) next.delete(name); else next.set(name, value); return next; }, { replace: true });
  const archived = useMemo(() => (course.data ? archivePlayers(course.data) : []), [course.data]);

  return (
    <div className="tb-stack">
      <div className="tb-squad-tools fc-players-top">
        <h1>Effectif</h1>
        <label>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M15 15L22 22" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Trouver un joueur" aria-label="Trouver un joueur" />
        </label>
      </div>
      <Chips label="Source des statistiques" value={scope} onChange={(v) => setParam('vue', v, 'club')}
        items={[['club', 'Club EA'], ['archives', course.data ? `${course.data.matches.length} matchs archivés` : 'Matchs archivés']]} />
      <div className="tb-selects">
        <label>Poste
          <span className="tb-select"><select value={pos[0]} onChange={(e) => setParam('poste', e.target.value, 'tous')}>
            {POSITIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select></span>
        </label>
        <label>Trier par
          <span className="tb-select"><select value={sort.key} onChange={(e) => setParam('tri', e.target.value, 'goals')}>
            {SORTS.filter((s) => scope === 'club' || s.archives).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select></span>
        </label>
      </div>
      {course.data && course.data.matches.length > 0 && <RaceLink sub={`${course.data.matches.length} matchs · buts, passes D., victoires`} />}
      <DataGate queries={scope === 'archives' ? [members, course] : [members]} skeleton={<Skeleton rows={[[[1], 90], [[1], 90], [[1], 90]]} />}>
        {() => {
          const rows = (scope === 'club' ? members.data!.map(fromMember) : archived.map((a) => fromArchive(a, members.data!)))
            .filter((r) => pos[2] === null || r.position === pos[2]);
          const value = (r: Row) => r.values[sort.key] ?? -1;
          const best = Math.max(...rows.map(value));
          const list = rows.filter((r) => r.gamertag.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => value(b) - value(a));
          if (list.length === 0) {
            return <div className="tb-stack"><div className="tb-panel">Aucun joueur trouvé.</div>
              <button type="button" className="tb-primary" onClick={() => { setQuery(''); setParam('poste', 'tous', 'tous'); }}>Effacer les filtres</button></div>;
          }
          return list.map((r) => (
            <Band key={r.gamertag} name={r.gamertag} to={r.id ? `/joueurs/${r.id}${scope === 'archives' ? '?vue=archives' : ''}` : undefined}
              featured={value(r) === best && best > 0} value={show(sort.key, r.values[sort.key])} unit={sort.unit}
              subtitle={`${r.position ? POS_LABEL[r.position] : 'Ancien joueur'} · ${r.matchesPlayed} matchs`}
              badge={<RoleBadge share={control.get(r.gamertag) ?? 0} />} />
          ));
        }}
      </DataGate>
    </div>
  );
}
