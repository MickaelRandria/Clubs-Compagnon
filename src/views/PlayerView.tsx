import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import type { CourseData } from '../../shared/course';
import type { Member } from '../../shared/types';
import { useCourse, useMembers } from '../api/queries';
import { archivePlayers, partners, lineOf } from '../components/tribune/archiveStats';
import { Band, Chips, Cutout, Fixture, HRow, RaceLink, RoleBadge, Stats } from '../components/tribune/bits';
import { useControlShare } from '../components/tribune/useControl';
import { DataGate } from '../components/ui/DataGate';
import { NotFoundBlock } from '../components/ui/NotFoundBlock';
import { Skeleton } from '../components/ui/Skeleton';
import { frNum } from '../lib/format';
import { usePageTitle } from '../lib/hooks';
import { POS_LABEL } from '../lib/labels';

type Scope = 'club' | 'archives';
const percent = (value: number | null) => (value === null ? '—' : `${value} %`);
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Fiche « tribune » d'un joueur : bannière, chiffres du club EA ou des archives, coéquipiers. */
export function PlayerView() {
  const id = Number(useParams().id);
  const members = useMembers();
  const player = members.data?.find((m) => m.id === id);
  usePageTitle(player?.gamertag ?? 'Joueur');

  if (members.data && !player) {
    return <NotFoundBlock title="Joueur introuvable" text="Ce joueur ne fait plus partie de l'effectif actif." to="/joueurs" cta="Voir l'effectif" />;
  }

  return (
    <DataGate queries={[members]} skeleton={<Skeleton rows={[[[1], 160], [[1], 90], [[1], 320]]} />}>
      {() => <Sheet player={player!} members={members.data!} />}
    </DataGate>
  );
}

function Sheet({ player: p, members }: { player: Member; members: Member[] }) {
  const course = useCourse();
  const share = useControlShare().get(p.gamertag) ?? 0;
  const [params, setParams] = useSearchParams();
  const scope: Scope = params.get('vue') === 'archives' ? 'archives' : 'club';
  const setScope = (v: Scope) => setParams((prev) => { const next = new URLSearchParams(prev); if (v === 'club') next.delete('vue'); else next.set('vue', v); return next; }, { replace: true });
  const archived = course.data?.matches.length ?? 0;

  return (
    <div className="tb-stack">
      <div className="tb-player-banner">
        <Cutout name={p.gamertag} />
        <span className="tb-tag">{POS_LABEL[p.position]}</span>
        <h1>{p.gamertag}</h1>
        <span className="tb-overall">{p.ovr} <i>GEN</i></span>
        {p.proName && <small>Pro : {p.proName}{p.heightCm ? ` · ${frNum(p.heightCm / 100, 2)} m` : ''}</small>}
      </div>
      {share >= 0.15 && (
        <div className="tb-panel tb-context">
          <RoleBadge share={share} /> <b>Contrôle de l’équipe</b>
          <p>Dans {Math.round(share * 100)} % de ses matchs archivés, il dirigeait toute l’équipe, bots compris. Ce rôle peut gonfler ses passes et ses actions ; les chiffres EA restent tels quels.</p>
        </div>
      )}
      <Chips label="Source des statistiques" value={scope} onChange={setScope}
        items={[['club', 'Club EA'], ['archives', archived ? `${archived} matchs archivés` : 'Matchs archivés']]} />
      {scope === 'club' ? <ClubSide p={p} /> : (
        <DataGate queries={[course]} skeleton={<Skeleton rows={[[[1], 90], [[1], 120], [[1], 260]]} />}>
          {() => <ArchiveSide p={p} data={course.data!} members={members} />}
        </DataGate>
      )}
      <Link to="/joueurs" className="tb-primary">Voir l’effectif</Link>
    </div>
  );
}

/** Ce qu'EA compte au club, sa carrière et ses 10 derniers matchs. */
function ClubSide({ p }: { p: Member }) {
  const maxGoals = Math.max(1, ...p.form.map((f) => f.goals));
  const c = p.career;
  return (
    <>
      <HRow title="Au club" aside={plural(p.matchesPlayed, 'match')} />
      <Stats items={[[p.goals, 'Buts'], [p.assists, 'Passes D.'], [percent(p.winPct), 'Victoires']]} />
      <Stats items={[[percent(p.passPct), 'Passes réussies'], [p.motm, 'Joueur du match'], [p.avgRating === null ? '—' : frNum(p.avgRating, 1), 'Note']]} />
      <Stats items={[[percent(p.shotPct), 'Tirs réussis'], [percent(p.tacklePct), 'Tacles réussis'], [p.redCards, 'Cartons rouges']]} />
      {c && (
        <>
          <HRow title="Carrière" aside="Tous clubs" />
          <div className="tb-panel tb-insight">
            <strong>{plural(c.matches, 'match')} · {plural(c.goals, 'but')} · {c.assists} passes D.</strong>
            <small>{c.matches > p.matchesPlayed
              ? `Avant ou ailleurs : ${c.matches - p.matchesPlayed} matchs, ${Math.max(0, c.goals - p.goals)} buts, ${Math.max(0, c.assists - p.assists)} passes D.`
              : 'Toute sa carrière Pro Clubs s’est jouée au FoodBall Club.'}</small>
            <small>{c.motm} fois joueur du match{c.rating !== null ? ` · note moyenne ${frNum(c.rating, 1)}` : ''}</small>
          </div>
        </>
      )}
      <HRow title="Forme" aside={`${p.form.length} derniers matchs`} />
      {p.form.length === 0 ? <div className="tb-panel">Aucune feuille de match EA pour l’instant.</div> : (
        <div className="tb-panel tb-formbars">
          {p.form.map((f, i) => (
            <Link key={f.matchId} to={`/matchs/${f.matchId}`} className={i === p.form.length - 1 ? 'is-last' : undefined}
              aria-label={`${plural(f.goals, 'but')}, note ${frNum(f.rating, 1)}`}>
              <span>{f.goals}</span>
              <i style={{ height: `${8 + (f.goals / maxGoals) * 52}px` }} />
              <small>{frNum(f.rating, 1)}</small>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

/** Recalculé sur les feuilles archivées : décisif par match, coéquipiers, matchs récents. */
function ArchiveSide({ p, data, members }: { p: Member; data: CourseData; members: Member[] }) {
  const a = useMemo(() => archivePlayers(data).find((x) => x.gamertag === p.gamertag), [data, p.gamertag]);
  const duos = useMemo(() => (a ? partners(data, a.index).slice(0, 3) : []), [data, a]);
  if (!a || a.matchesPlayed === 0) return <div className="tb-panel">Aucune feuille archivée pour ce joueur.</div>;
  const recent = a.played.slice(0, 10);
  const recentGoals = recent.reduce((s, m) => s + (lineOf(m, a.index)?.[1] ?? 0), 0);
  const recentAssists = recent.reduce((s, m) => s + (lineOf(m, a.index)?.[2] ?? 0), 0);
  const perMatch = a.combined / a.matchesPlayed;
  return (
    <>
      <HRow title="Dans l’archive" aside={plural(a.matchesPlayed, 'match')} />
      <Stats items={[[a.goals, 'Buts'], [a.assists, 'Passes D.'], [percent(a.winPct), 'Victoires']]} />
      <Stats items={[[percent(a.passPct), 'Passes réussies'], [percent(a.shotPct), 'Tirs convertis'], [a.controlled, 'Aux commandes']]} />
      <HRow title="Zoom archives" aside={`${a.wins} victoires`} />
      <div className="tb-panel tb-insight">
        <strong>{frNum(perMatch, 1)} action{perMatch >= 2 ? 's' : ''} décisive{perMatch >= 2 ? 's' : ''} par match</strong>
        <small>{plural(a.goals, 'but')} + {a.assists} passes D. sur {plural(a.matchesPlayed, 'match')}</small>
        <small>{recent.length >= 10 ? '10 dernières apparitions' : plural(recent.length, 'apparition')} · {plural(recentGoals, 'but')} et {recentAssists} passes D.</small>
      </div>
      {duos.length > 0 && (
        <>
          <HRow title="Coéquipiers" aside="Matchs en commun" />
          {duos.map(({ player, n, w }) => {
            const m = members.find((x) => x.gamertag === player.gamertag);
            const id = m?.id ?? player.memberId;
            return (
              <Band key={player.gamertag} name={player.gamertag} to={id ? `/joueurs/${id}?vue=archives` : undefined}
                value={`${Math.round((w * 100) / n)} %`} unit="Victoires" subtitle={`${w} victoires sur ${plural(n, 'match')}`} />
            );
          })}
        </>
      )}
      <RaceLink sub={`${data.matches.length} matchs · buts, passes D., victoires`} />
      <HRow title="Matchs récents" aside="Archives" />
      {recent.map((m) => <Fixture key={m.id} match={m} />)}
    </>
  );
}
