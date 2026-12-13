import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { srText } from '../../shared/skill-rating';
import type { MatchPlayer, Member } from '../../shared/types';
import { ApiError } from '../api/client';
import { useMatchDetail, useMembers } from '../api/queries';
import { DivisionImpact } from '../components/division/DivisionImpact';
import { MatchCoachDebrief, WRITE_NOTE_EVENT } from '../components/matches/MatchCoachDebrief';
import { MatchDuel } from '../components/matches/MatchDuel';
import { MatchLineup } from '../components/matches/MatchLineup';
import { NoteForm } from '../components/matches/NoteForm';
import { NoteList } from '../components/matches/NoteList';
import { OpponentCard } from '../components/matches/OpponentCard';
import { Band, Board, Chips, HRow, RoleBadge, Stats } from '../components/tribune/bits';
import { useControlShare } from '../components/tribune/useControl';
import { DataGate } from '../components/ui/DataGate';
import { NotFoundBlock } from '../components/ui/NotFoundBlock';
import { Skeleton } from '../components/ui/Skeleton';
import { usePageTitle } from '../lib/hooks';

// Feuille de match « tribune » : l'affiche, le débrief du coach en story, les notes des joueurs
// en bandes (la meilleure en bleu), puis le détail rangé en onglets (?onglet=).
const TABS = [
  { id: 'notes', label: 'Notes' },
  { id: 'compos', label: 'Compos' },
  { id: 'adversaire', label: 'Adversaire' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const rating = (x: number) => x.toFixed(1).replace('.', ',').replace(',0', '');
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function MatchDetailView() {
  const matchId = Number(useParams().id);
  const detail = useMatchDetail(matchId);
  const members = useMembers();
  const control = useControlShare();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((t) => t.id === params.get('onglet'))?.id ?? 'notes';
  const [writing, setWriting] = useState(false);
  const [side, setSide] = useState<'ours' | 'theirs'>('ours');
  usePageTitle(detail.data ? `vs ${detail.data.match.opponent}` : 'Match');

  const showTab = (id: Tab) => setParams((p) => { const next = new URLSearchParams(p); if (id === 'notes') next.delete('onglet'); else next.set('onglet', id); return next; }, { replace: true });

  // « Écrire la note du match » depuis la story : onglet Notes, formulaire ouvert.
  useEffect(() => {
    const open = () => {
      showTab('notes');
      setWriting(true);
      window.setTimeout(() => document.getElementById('note-form-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    };
    window.addEventListener(WRITE_NOTE_EVENT, open);
    return () => window.removeEventListener(WRITE_NOTE_EVENT, open);
  });

  const unknown = !Number.isInteger(matchId) || matchId <= 0 || (detail.error instanceof ApiError && detail.error.status === 404);
  if (unknown) {
    return <NotFoundBlock title="Match introuvable" text="Ce match n'existe pas ou n'est plus en base." to="/matchs" cta="Retour aux matchs" />;
  }

  return (
    <DataGate queries={[detail, members]} skeleton={<Skeleton rows={[[[1], 200], [[1], 320]]} />}>
      {() => {
        const { match, players, notes, opponent } = detail.data!;
        const sheet = [...(players ?? [])].sort((a, b) => b.rating - a.rating);
        const counts: Partial<Record<Tab, number>> = { notes: notes.length };
        return (
          <div className="tb-stack fc-detail">
            <Board match={match} />
            <MatchCoachDebrief match={match} players={players ?? []} />
            <Stats items={[
              [match.shots ?? '–', 'Tirs'],
              [match.opponentSkillRating === null ? '–' : srText(match.opponentSkillRating, match.opponentSrEstimated), 'Niveau rival'],
              [sheet.length || '–', 'Joueurs'],
            ]} />
            <DivisionImpact matchId={match.id} />
            {sheet.length > 0 && <>
              <HRow title="Feuille de match" aside="Note / 10" />
              {sheet.map((p, i) => <SheetBand key={p.gamertag} player={p} members={members.data!} best={i === 0} share={control.get(p.gamertag) ?? 0} />)}
            </>}

            <Chips label="Détail du match" value={tab} onChange={showTab}
              items={TABS.map((t) => [t.id, counts[t.id] ? `${t.label} ${counts[t.id]}` : t.label] as [Tab, string])} />
            <div className="fc-detail-panel tb-stack">
              {tab === 'notes' && (
                <>
                  {writing ? <NoteForm matchId={matchId} members={members.data!} />
                    : <button type="button" className="tb-primary fc-detail-write" onClick={() => setWriting(true)}>+ Ajouter une note</button>}
                  <NoteList notes={notes} />
                </>
              )}
              {tab === 'compos' && (
                <>
                  <MatchDuel ours={players ?? []} theirs={opponent?.players ?? []} opponent={match.opponent} color={opponent?.kitColor} />
                  {(opponent?.players.length ?? 0) > 0 && (
                    <Chips label="Feuille de match affichée" value={side} onChange={setSide}
                      items={[['ours', 'FoodBall Club'], ['theirs', match.opponent]]} />
                  )}
                  <div className="fc-lineups">
                    {side === 'ours' || !opponent?.players.length
                      ? <MatchLineup players={players ?? []} />
                      : <MatchLineup players={opponent.players} title={match.opponent} id="fc-lineup-opponent" />}
                  </div>
                </>
              )}
              {tab === 'adversaire' && <OpponentCard detail={detail.data!} />}
            </div>
          </div>
        );
      }}
    </DataGate>
  );
}

function SheetBand({ player: p, members, best, share }: { player: MatchPlayer; members: Member[]; best: boolean; share: number }) {
  const member = members.find((m) => m.gamertag === p.gamertag);
  return (
    <Band name={p.gamertag} to={member ? `/joueurs/${member.id}` : undefined} featured={best}
      value={rating(p.rating)} unit={p.motm ? 'Homme du match' : 'Note'}
      subtitle={`${plural(p.goals, 'but')} · ${plural(p.assists, 'passe')} D.`}
      badge={<RoleBadge share={share} />} />
  );
}
