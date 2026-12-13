import { NavLink, useLocation } from 'react-router';
import { useBetsStatus } from '../../api/bets';
import { Glyph, type GlyphName } from '../ui/Glyph';

interface NavItem {
  to: string;
  label: string;
  glyph: GlyphName;
  end?: boolean;
  /** Préfixes d'adresses qui appartiennent aussi à cet onglet. */
  also?: string[];
}

// Cinq onglets fixes (refonte tribune) : FC 27 vit désormais dans Club et dans le profil.
const ITEMS: NavItem[] = [
  { to: '/', label: 'Accueil', glyph: 'home', end: true, also: ['/profil', '/musique'] },
  { to: '/matchs', label: 'Matchs', glyph: 'ball' },
  { to: '/joueurs', label: 'Effectif', glyph: 'users' },
  { to: '/club', label: 'Club', glyph: 'shield', also: ['/fc27', '/playoffs'] },
  { to: '/paris', label: 'FoodBet', glyph: 'coin' },
];

/** Barre basse à cinq destinations, toujours les mêmes, à portée de pouce. */
export function BottomNav() {
  const location = useLocation();
  const bets = useBetsStatus().status;
  const handleItemClick = (to: string) => {
    if (location.pathname === to) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav className="fc-bottom-nav tb-nav" aria-label="Navigation principale">
      {ITEMS.map((item) => {
        const extra = item.also?.some((p) => location.pathname.startsWith(p)) ?? false;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => handleItemClick(item.to)}
            className={({ isActive }) => `fc-bnav-item${isActive || extra ? ' is-active' : ''}`}
            aria-current={extra ? 'page' : undefined}
          >
            <span className="fc-bnav-icon">
              <Glyph name={item.glyph} size={22} />
              {item.to === '/paris' && (bets.live === 'open' || bets.live === 'voting') && <span className="fc-bnav-live" aria-label={bets.live === 'open' ? 'Paris ouverts' : 'Vote ouvert'} />}
            </span>
            <span className="fc-bnav-label">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
