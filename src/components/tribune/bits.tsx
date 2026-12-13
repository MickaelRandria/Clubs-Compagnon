// Briques de la refonte « tribune » (maquette Codex validée le 13/12/2026) : portraits détourés,
// maillots, écussons d'adversaires, bandes de joueurs, affiche de match, lignes et puces.
// Classes tb- : styles/tribune.css.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { MatchResult } from '../../../shared/types';
import { initials, photoOf } from '../../lib/player-photos';

/** Maillot aux initiales, pour un joueur sans portrait ou la tuile Identité. */
export function Shirt({ code, base = '#174ac8', stripe = '#83dcff' }: { code: string; base?: string; stripe?: string }) {
  return (
    <svg className="tb-shirt" viewBox="0 0 120 114" aria-hidden="true">
      <path fill={base} d="M42 6Q60 16 78 6L103 16L119 46L99 58L90 46L94 111Q60 115 26 111L30 46L21 58L1 46L17 16Z" />
      <path fill="#041338" opacity=".35" d="M29 81L90 46L92 64L28 100ZM26 107L92 70L93 78L27 114Z" />
      <path fill="none" stroke="#010d27" strokeWidth="4" opacity=".33" d="M23 18L32 44L30 108M97 18L88 44L90 108" />
      <path fill="none" stroke={stripe} strokeWidth="5" d="M41 6Q60 28 79 6M4 42L24 53M116 42L96 53" />
      <path fill={stripe} opacity=".72" d="M16 17L38 8L41 11L13 22ZM104 17L82 8L79 11L107 22Z" />
      <text x="60" y="77" textAnchor="middle" fill="white" fontSize="40" fontWeight="800" fontFamily="var(--fc-display)">{code}</text>
    </svg>
  );
}

/** Portrait détouré du joueur, ou son maillot aux initiales. */
export function Cutout({ name, className = '' }: { name: string; className?: string }) {
  const photo = photoOf(name);
  return <span className={`tb-cutout ${className}`}>{photo ? <img src={photo} alt="" loading="lazy" /> : <Shirt code={initials(name)} />}</span>;
}

/** Petit portrait rond (chips, en-tête). */
export function Face({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const photo = photoOf(name) ?? avatarUrl ?? null;
  return photo ? <img className="tb-face" src={photo} alt="" /> : <b className="tb-face tb-face--ini">{initials(name)}</b>;
}

const RIVAL_COLORS: [string, string][] = [['#841d43', '#ffd786'], ['#116545', '#a8f3c6'], ['#442398', '#c8bcff'], ['#bb2f1e', '#fff1db'], ['#123358', '#8adfff'], ['#225262', '#f3d9a2']];
const RIVAL_SHAPES = ['M6 9L29 3L52 9V30Q52 48 29 59Q6 48 6 30Z', 'M29 4a25 25 0 1 1 0 50a25 25 0 1 1 0-50', 'M5 7H53L49 40L29 58L9 40Z'];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Écusson d'adversaire composé de ses initiales : EA ne fournit pas de blason exploitable pour FC 27. */
export function Emblem({ opponent }: { opponent: string }) {
  const words = opponent.trim().split(/\s+/);
  const letters = (words.length === 1 ? words[0].slice(0, 2) : words.slice(0, 2).map((w) => w[0]).join('')).toUpperCase();
  const h = hash(opponent.toLowerCase());
  const [fill, edge] = RIVAL_COLORS[h % RIVAL_COLORS.length];
  return (
    <svg className="tb-rival" aria-hidden="true" viewBox="0 0 58 62">
      <path fill={fill} stroke={edge} strokeWidth="3" d={RIVAL_SHAPES[(h >> 3) % 3]} />
      <path fill={edge} opacity=".22" d="M18 9H25V47L18 41ZM33 9H40V41L33 47Z" />
      <path d="M29 9l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Z" fill={edge} />
      <path fill="#071126" opacity=".75" d="M6 22H52V41H6Z" />
      <text x="29" y="38" textAnchor="middle" fill="white" fontWeight="800" fontFamily="var(--fc-display)" fontSize="19">{letters}</text>
    </svg>
  );
}

/** Notre blason (le F du club). */
export function ClubCrest() {
  return <img className="tb-crest" src="/favicon.svg" alt="" />;
}

export const RESULT_LETTER: Record<MatchResult, string> = { win: 'V', draw: 'N', loss: 'D' };
export const RESULT_WORD: Record<MatchResult, string> = { win: 'Victoire', draw: 'Nul', loss: 'Défaite' };

const PARIS_DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const PARIS_TIME = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
/** « 27 oct. · 23:56 », à l'heure de Paris. */
export const kickoff = (iso: string) => `${PARIS_DAY.format(new Date(iso))} · ${PARIS_TIME.format(new Date(iso))}`;

interface MatchLike { id: number; playedAt: string; opponent: string; goalsFor: number; goalsAgainst: number; result: MatchResult; type?: string }

/** L'affiche d'un match : blasons face à face et le score au milieu. */
export function Board({ match, label, to }: { match: MatchLike; label?: string; to?: string }) {
  const tag = label ?? (match.type === 'playoff' ? 'Playoffs' : match.type === 'friendly' ? 'Amical' : 'Ligue');
  const body = (
    <>
      <span className="tb-match-meta"><b>{tag}</b>{kickoff(match.playedAt)}</span>
      <span className="tb-faceoff">
        <ClubCrest />
        <strong>{match.goalsFor}<i>–</i>{match.goalsAgainst}</strong>
        <Emblem opponent={match.opponent} />
        <b>FoodBall Club</b>
        <span>{RESULT_WORD[match.result]}</span>
        <b>{match.opponent}</b>
      </span>
    </>
  );
  return to ? <Link to={to} className="tb-board tb-relief">{body}</Link> : <div className="tb-board">{body}</div>;
}

/** Une ligne de match : V/N/D, écusson, adversaire, date et score. */
export function Fixture({ match, to }: { match: MatchLike; to?: string }) {
  return (
    <Link to={to ?? `/matchs/${match.id}`} className="tb-line tb-fixture fc-mrow tb-relief">
      <span className={`tb-flag tb-flag--${match.result}`} aria-label={RESULT_WORD[match.result]}>{RESULT_LETTER[match.result]}</span>
      <Emblem opponent={match.opponent} />
      <span className="tb-copy"><strong>{match.opponent}</strong><small>{kickoff(match.playedAt)}{match.type === 'playoff' ? ' · Playoffs' : ''}</small></span>
      <b>{match.goalsFor} – {match.goalsAgainst}</b>
    </Link>
  );
}

/** La bande d'un joueur : portrait détouré, nom, sous-titre et un chiffre. */
export function Band({ name, to, value, unit, subtitle, badge, featured = false }: {
  name: string; to?: string; value: ReactNode; unit: string; subtitle: ReactNode; badge?: ReactNode; featured?: boolean;
}) {
  const body = (
    <>
      <Cutout name={name} />
      <span className="tb-identity"><strong>{name}</strong><small>{subtitle}</small>{badge}</span>
      <span className="tb-figure">{value}<small>{unit}</small></span>
    </>
  );
  const cls = `tb-band tb-relief${featured ? ' is-featured' : ''}`;
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Titre de section : à gauche le titre, à droite une précision. */
export function HRow({ title, aside, as: Tag = 'h2' }: { title: ReactNode; aside?: ReactNode; as?: 'h1' | 'h2' }) {
  return <div className="tb-hrow"><Tag>{title}</Tag>{aside != null && <span>{aside}</span>}</div>;
}

/** Rangée de chiffres. */
export function Stats({ items }: { items: [ReactNode, string][] }) {
  return <div className="tb-stats">{items.map(([value, label]) => <div key={label}><b>{value}</b><small>{label}</small></div>)}</div>;
}

/** Puces de filtre (une seule active). */
export function Chips<T extends string>({ items, value, onChange, label }: { items: [T, ReactNode][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="tb-chips" role="group" aria-label={label}>
      {items.map(([k, v]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>{v}</button>)}
    </div>
  );
}

/** Puces qui sont des liens (onglets de sous-pages). */
export function LinkChips({ items, current, label }: { items: [string, ReactNode, string][]; current: string; label: string }) {
  return (
    <nav className="tb-chips" aria-label={label}>
      {items.map(([k, v, to]) => <Link key={k} to={to} replace aria-current={k === current ? 'page' : undefined}>{v}</Link>)}
    </nav>
  );
}

/** Une ligne cliquable : texte à gauche, valeur à droite. */
export function Line({ to, title, sub, value, onClick, className = '' }: { to?: string; title: ReactNode; sub?: ReactNode; value?: ReactNode; onClick?: () => void; className?: string }) {
  const body = <><span className="tb-copy"><strong>{title}</strong>{sub != null && <small>{sub}</small>}</span>{value != null && <b>{value}</b>}</>;
  if (to) return <Link to={to} className={`tb-line ${className}`}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={`tb-line ${className}`}>{body}</button>;
  return <div className={`tb-line ${className}`}>{body}</div>;
}

/** Le raccourci vers la course au classement. */
export function RaceLink({ sub }: { sub: string }) {
  return (
    <Link to="/club/course" className="tb-race-link tb-relief">
      <span className="tb-race-icon" aria-hidden="true"><i /><i /><i /></span>
      <span>Course au classement<small>{sub}</small></span>
      <b aria-hidden="true">▶</b>
    </Link>
  );
}

/** Bouton large en aplat (archives, débrief…). */
export function WideLink({ to, children, onClick }: { to?: string; children: ReactNode; onClick?: () => void }) {
  if (to) return <Link to={to} className="tb-wide">{children}</Link>;
  return <button type="button" className="tb-wide" onClick={onClick}>{children}</button>;
}

/** Le badge du rôle « Tout » (contrôle de toute l'équipe). */
export function RoleBadge({ share }: { share: number }) {
  if (share < 0.15) return null;
  return <span className="tb-role" title="Contrôle souvent toute l'équipe, bots compris">Tout · {share >= 0.4 ? 'souvent' : 'parfois'}</span>;
}
