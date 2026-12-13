import { Link } from 'react-router';
import { divisionLabel } from '../../shared/division';
import type { Club, Match, Member } from '../../shared/types';
import { useBetsStatus } from '../api/bets';
import { useClub, useMatches, useMembers } from '../api/queries';
import { PromotionVideoTile } from '../components/division/PromotionVideoTile';
import { RelegationAlert } from '../components/division/RelegationAlert';
import { LobbyMusic } from '../components/home/LobbyMusic';
import { RecapsTile } from '../components/home/RecapsTile';
import { Cutout, RESULT_LETTER } from '../components/tribune/bits';
import { DataGate } from '../components/ui/DataGate';
import { Skeleton } from '../components/ui/Skeleton';
import { usePageTitle } from '../lib/hooks';

const CUP = 'M6 3H18V9A6 6 0 0 1 6 9Z M6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 15V20M7 21H17';
const CHART = 'M4 20V14M10 20V9M16 20V12M22 20V4';
const FILM = 'M5 3H19V21H5ZM9 8H15M9 12H15M9 16H13';
const Icon = ({ d }: { d: string }) => <svg className="tb-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** Accueil « tribune » : le score d'abord, la montée et le pari du soir dans le même écran. */
export function HomeView() {
  usePageTitle();
  const club = useClub();
  const members = useMembers();
  const matches = useMatches();

  return (
    <DataGate queries={[club, members, matches]} skeleton={<Skeleton rows={[[[1], 260], [[1, 1], 150], [[1], 80]]} />}>
      {() => {
        const c = club.data!;
        const list = matches.data!;
        return (
          <div className="tb-grid">
            {c.progress?.status === 'tracking' && c.progress.relegationMatchNext && <RelegationAlert progress={c.progress} />}
            {list[0] && <LastMatchHero match={list[0]} />}
            <DivisionTile club={c} />
            <FormTile club={c} matches={list} />
            <FoodBetCard />
            <LobbyMusic variant="line" />
            <PromotionVideoTile club={c} />
            <RecapsTile />
            <ScorerSpot members={members.data!} />
            <Link to="/playoffs" className="tb-spot tb-spot--night tb-half tb-relief">
              <span className="tb-kicker">Les archives</span>
              <b>Nuit Inhouse</b>
            </Link>
          </div>
        );
      }}
    </DataGate>
  );
}

function LastMatchHero({ match }: { match: Match }) {
  return (
    <Link to={`/matchs/${match.id}`} className="tb-hero fc-card--last tb-relief">
      <span className="tb-hero-art" aria-hidden="true"><img src="/images/ui/player-cutout.webp" alt="" /></span>
      <span className="tb-tag">Dernier match</span>
      <strong className="tb-score">{match.goalsFor}<i>–</i>{match.goalsAgainst}</strong>
      <span className="tb-opp">vs {match.opponent}</span>
      <span className="tb-cta"><Icon d={FILM} />Feuille de match</span>
    </Link>
  );
}

/** La division et les points vers la montée (ou, faute de suivi, le bilan de montées). */
function DivisionTile({ club }: { club: Club }) {
  const p = club.progress;
  const division = p?.division ?? club.season?.division ?? club.bestDivision;
  const tracking = p && p.status === 'tracking' && p.division > 1;
  const left = tracking ? Math.max(0, p.target - p.points) : 0;
  return (
    <Link to="/club/progression" className="tb-tile tb-half tb-relief">
      <span className="tb-stathead"><Icon d={CUP} />{division != null ? divisionLabel(division) : 'Division'}</span>
      {tracking ? (
        <>
          <strong>{p.seriesStarted ? p.streak : p.points} <span>/ {p.seriesStarted ? p.streakNeeded : p.target} {p.seriesStarted ? 'V' : 'pts'}</span></strong>
          <small>{p.targetReached ? 'Objectif atteint' : p.seriesStarted ? `Série finale vers la ${divisionLabel(p.division - 1)}` : `${left} pt${left > 1 ? 's' : ''} avant la ${divisionLabel(p.division - 1).replace('Division ', 'D')}`}</small>
          <span className="tb-meter" style={{ ['--fill' as string]: `${Math.min(100, ((p.seriesStarted ? p.streak / Math.max(1, p.streakNeeded) : p.points / Math.max(1, p.target)) * 100))}%` }} />
        </>
      ) : (
        <>
          <strong>{club.promotions} <span>montée{club.promotions > 1 ? 's' : ''}</span></strong>
          <small>{club.relegations} descente{club.relegations > 1 ? 's' : ''}</small>
        </>
      )}
    </Link>
  );
}

/** La série en cours et les cinq derniers résultats. */
function FormTile({ club, matches }: { club: Club; matches: Match[] }) {
  const last5 = matches.slice(0, 5).reverse();
  const [n, label] = club.winStreak >= 2 ? [club.winStreak, 'victoires de suite']
    : club.unbeatenStreak >= 2 ? [club.unbeatenStreak, 'sans défaite'] : [club.skillRating, 'skill rating'];
  return (
    <Link to="/matchs" className="tb-tile tb-half fc-series tb-relief">
      <span className="tb-stathead"><Icon d={CHART} />Série en cours</span>
      <strong>{n} <span>{n === club.skillRating ? 'SR' : 'matchs'}</span></strong>
      <small>{label}</small>
      <span className="tb-form">{last5.map((m) => <b key={m.id} className={`is-${m.result}`}>{RESULT_LETTER[m.result]}</b>)}</span>
    </Link>
  );
}

/** FoodBet : l'état de la soirée et le bouton qui y mène. */
function FoodBetCard() {
  const { status } = useBetsStatus();
  const [sub, cta] = status.access === 'locked' ? ['Ouverture prochainement', 'Voir']
    : status.live === 'open' ? ['Paris ouverts', 'Parier']
      : status.live === 'voting' ? ['Vote ouvert', 'Voter']
        : status.live === 'locked' ? ['Session en cours', 'Suivre']
          : ['Tickets et résultats', 'Ouvrir'];
  return (
    <Link to="/paris" className="tb-food tb-relief">
      <span className="tb-coin" aria-hidden="true">F</span>
      <span><strong>FOOD<i>BET</i></strong><small>{sub}</small></span>
      <span className="tb-cta">{cta}</span>
    </Link>
  );
}

/** Le meilleur buteur du club, en portrait. */
function ScorerSpot({ members }: { members: Member[] }) {
  const top = [...members].sort((a, b) => b.goals - a.goals)[0];
  if (!top) return null;
  return (
    <Link to={`/joueurs/${top.id}`} className="tb-spot tb-half tb-relief">
      <Cutout name={top.gamertag} />
      <span className="tb-kicker">{top.goals} buts</span>
      <b>{top.gamertag}</b>
    </Link>
  );
}
