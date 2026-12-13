import { useState } from 'react';
import type { MatchResult } from '../../shared/types';
import { useCourse } from '../api/queries';
import { Chips, Fixture, HRow, RaceLink, Stats } from '../components/tribune/bits';
import { DataGate } from '../components/ui/DataGate';
import { Skeleton } from '../components/ui/Skeleton';
import { usePageTitle } from '../lib/hooks';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const PARIS_MONTH = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' });
const PARIS_DAY = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric' });
const PAGE = 15;
type Result = 'all' | MatchResult;

/** Archives : tous les matchs gardés en base, par mois et par résultat, 15 par page. */
export function ArchivesView() {
  usePageTitle('Archives des matchs');
  const course = useCourse();
  const [period, setPeriod] = useState('all');
  const [result, setResult] = useState<Result>('all');
  const [page, setPage] = useState(0);

  return (
    <DataGate queries={[course]} skeleton={<Skeleton rows={[[[1], 120], [[1], 520]]} />}>
      {() => {
        const all = course.data!.matches.map((m) => ({ ...m, month: PARIS_MONTH.format(new Date(m.playedAt)) })).reverse();
        if (all.length === 0) return <div className="tb-panel">Aucun match archivé pour l’instant.</div>;
        const months = [...new Set(all.map((m) => m.month))].sort();
        const games = period === 'all' ? all : all.filter((m) => m.month === period);
        const shown = result === 'all' ? games : games.filter((m) => m.result === result);
        const pages = Math.max(1, Math.ceil(shown.length / PAGE));
        const current = Math.min(page, pages - 1);
        const count = (r: MatchResult) => games.filter((m) => m.result === r).length;
        const first = all[all.length - 1], last = all[0];
        const pager = (
          <div className="tb-pager">
            <button type="button" disabled={current === 0} onClick={() => { setPage(current - 1); window.scrollTo({ top: 0 }); }}>Précédent</button>
            <span>{current + 1} / {pages}</span>
            <button type="button" disabled={current + 1 >= pages} onClick={() => { setPage(current + 1); window.scrollTo({ top: 0 }); }}>Suivant</button>
          </div>
        );
        return (
          <div className="tb-stack">
            <HRow title="Archives" aside={`${PARIS_DAY.format(new Date(first.playedAt)).replace(/ \d{4}$/, '')} au ${PARIS_DAY.format(new Date(last.playedAt))}`} />
            {months.length > 1 && (
              <Chips label="Période" value={period} onChange={(v) => { setPeriod(v); setPage(0); }}
                items={[['all', 'Tout'], ...months.slice(-4).map((m) => [m, MONTHS[Number(m.slice(5, 7)) - 1]] as [string, string])]} />
            )}
            <Stats items={[[games.length, 'Matchs'], [games.reduce((s, m) => s + m.goalsFor, 0), 'Buts'], [games.filter((m) => m.goalsAgainst === 0).length, 'Sans encaisser']]} />
            <RaceLink sub={`${all.length} matchs, buts, passes D. et forme du club`} />
            <Chips label="Résultat" value={result} onChange={(v) => { setResult(v); setPage(0); }}
              items={[['all', `Tous ${games.length}`], ['win', `Victoires ${count('win')}`], ['draw', `Nuls ${count('draw')}`], ['loss', `Défaites ${count('loss')}`]]} />
            {shown.length === 0 ? <div className="tb-panel">Aucun match sur cette période.</div> : (
              <>
                {pages > 1 && pager}
                {shown.slice(current * PAGE, current * PAGE + PAGE).map((m) => <Fixture key={m.id} match={m} />)}
                {pages > 1 && pager}
              </>
            )}
            <p className="tb-panel"><small>Horaires de Paris. EA ne garde que ses derniers matchs : les archives couvrent ceux que l’app a reçus depuis sa mise en route.</small></p>
          </div>
        );
      }}
    </DataGate>
  );
}
