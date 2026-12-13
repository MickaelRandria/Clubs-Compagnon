import { useLocation, useNavigate } from 'react-router';

const CLUB_LABELS: Record<string, string> = { progression: 'Progression', niveau: 'Niveau', bilan: 'Bilan', course: 'Course', identite: 'Identité', fc27: 'Saison FC 27' };

/** Titre de la sous-page et page parente, déduits de l'adresse. Rien sur les cinq onglets. */
export function subPageOf(pathname: string): { title: string; parent: string } | null {
  if (pathname === '/matchs/archives') return { title: 'Archives', parent: '/matchs' };
  if (/^\/matchs\/[^/]+/.test(pathname)) return { title: 'Feuille de match', parent: '/matchs' };
  const club = pathname.match(/^\/club\/([^/]+)/);
  if (club) return { title: CLUB_LABELS[club[1]] ?? 'Club', parent: '/club' };
  if (/^\/joueurs\/[^/]+/.test(pathname)) return { title: 'Fiche joueur', parent: '/joueurs' };
  switch (pathname) {
    case '/playoffs': return { title: 'Nuit Inhouse', parent: '/club' };
    case '/profil': return { title: 'Mon profil', parent: '/' };
    case '/musique': return { title: 'Musique', parent: '/' };
    case '/fc27': return { title: 'Saison FC 27', parent: '/club' };
    default: return null;
  }
}

/** Barre « Retour » des sous-pages : revient à l'écran précédent, ou à la page parente si on arrive par un lien. */
export function Breadcrumb() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const sub = subPageOf(pathname);
  if (!sub) return null;
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(sub.parent);
  };
  return (
    <nav className="tb-sub" aria-label="Navigation">
      <button type="button" className="tb-back" onClick={back}>Retour</button>
      <span>{sub.title}</span>
    </nav>
  );
}
