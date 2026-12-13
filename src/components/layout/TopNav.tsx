import { Link } from 'react-router';
import { useMe } from '../../api/auth';
import { useProfile } from '../../api/profile';
import { photoOf } from '../../lib/player-photos';
import { Glyph } from '../ui/Glyph';
import { useCoach } from '../coach/CoachContext';

/** En-tête « tribune » : le logo du club, le Coach IA et sa propre fiche (portrait, pseudo, OVR). */
export function TopNav() {
  const { openCoach } = useCoach();
  const me = useMe();
  const profile = useProfile();
  const account = me.data?.signedIn ? me.data.account : null;
  const player = account ? profile.data?.player : null;
  const label = player?.gamertag ?? (account ? account.displayName || account.username : 'Connexion');
  const photo = player ? photoOf(player.gamertag) : null;
  const avatar = photo ?? account?.avatarUrl ?? null;

  return (
    <header className="fc-top tb-head">
      <Link to="/" className="tb-logo" aria-label="Accueil FoodBall Club">
        <img src="/favicon.svg" alt="" />
        <span>FOODBALL<em>CLUB</em></span>
      </Link>
      <button type="button" onClick={() => openCoach()} className="fc-coach-nav-trigger tb-coach" aria-label="Ouvrir le Coach IA" title="Poser une question au Coach IA">
        <Glyph name="bolt" size={18} />
      </button>
      <Link to="/profil" className={`tb-user${photo ? ' has-cutout' : ''}`} aria-label={`${label} · mon profil`}>
        {avatar ? <img src={avatar} alt="" /> : <b className="tb-user-ini" aria-hidden="true">{account ? label.slice(0, 2).toUpperCase() : '→'}</b>}
        <span>{label}</span>
        {player && <b className="tb-user-ovr" title="OVR de ton joueur">{player.ovr}</b>}
      </Link>
    </header>
  );
}
