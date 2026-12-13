import { useSearchParams } from 'react-router';
import type { MatchResult } from '../../shared/types';
import { useMatches } from '../api/queries';
import { Board, Chips, Fixture, WideLink } from '../components/tribune/bits';
import { DataGate } from '../components/ui/DataGate';
import { Skeleton } from '../components/ui/Skeleton';
import { usePageTitle } from '../lib/hooks';

/** Filtres de résultat, avec leur valeur dans l'URL (?resultat=…). */
const FILTERS = [
  { param: 'tous', result: null, label: 'Tous' },
  { param: 'victoires', result: 'win', label: 'Victoires' },
  { param: 'nuls', result: 'draw', label: 'Nuls' },
  { param: 'defaites', result: 'loss', label: 'Défaites' },
] as const satisfies ReadonlyArray<{ param: string; result: MatchResult | null; label: string }>;
type FilterParam = (typeof FILTERS)[number]['param'];

/** Matchs « tribune » : l'affiche du dernier match, les archives, puis les résultats récents. */
export function MatchesView() {
  usePageTitle('Matchs');
  const matches = useMatches();
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.find((f) => f.param === params.get('resultat')) ?? FILTERS[0];

  const setFilter = (value: FilterParam) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === 'tous') next.delete('resultat');
      else next.set('resultat', value);
      return next;
    }, { replace: true });

  return (
    <DataGate queries={[matches]} skeleton={<Skeleton rows={[[[1], 200], [[1], 520]]} />}>
      {() => {
        const all = matches.data!;
        if (all.length === 0) {
          return <div className="tb-stack"><div className="tb-panel">Aucun match enregistré pour l’instant.</div><WideLink to="/matchs/archives">Voir les archives</WideLink></div>;
        }
        const shown = filter.result === null ? all : all.filter((m) => m.result === filter.result);
        const [first, ...rest] = shown;
        const count = (r: MatchResult | null) => (r === null ? all.length : all.filter((m) => m.result === r).length);
        return (
          <div className="tb-stack">
            {first
              ? <Board match={first} to={`/matchs/${first.id}`} label={first === all[0] ? 'Dernier match' : 'Plus récent'} />
              : <div className="tb-panel">Aucun match « {filter.label.toLowerCase()} » parmi les derniers résultats.</div>}
            <WideLink to="/matchs/archives">Consulter tous les matchs archivés</WideLink>
            <Chips label="Résultat" value={filter.param} onChange={setFilter}
              items={FILTERS.map((f) => [f.param, `${f.label} ${count(f.result)}`] as [FilterParam, string])} />
            {rest.map((m) => <Fixture key={m.id} match={m} />)}
          </div>
        );
      }}
    </DataGate>
  );
}
