import type { DivisionEvent } from '../../../shared/types';

// Films de montée : une vidéo finie (motion design + voix off), montrée en plein écran à chaque
// ouverture de l'app tant que cette montée est le dernier événement de division du club, et à
// revoir depuis l'accueil. Une nouvelle montée = un nouveau film et une entrée de plus ici.

export interface PromotionFilm {
  /** Division d'arrivée, numérotée comme EA (2 = Division 1). */
  toDivision: number;
  /** Jour de la montée, heure de Paris (AAAA-MM-JJ). */
  date: string;
  video: string;
  poster: string;
  title: string;
}

const FILMS: PromotionFilm[] = [
  {
    toDivision: 2,
    date: '2026-11-24',
    video: '/videos/montee-d1-24-11.mp4',
    poster: '/videos/montee-d1-24-11.jpg',
    title: 'Retour en Division 1',
  },
];

const parisDay = (iso: string) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));

/** Le film de cette montée, sinon null. */
export function filmFor(event: DivisionEvent | undefined | null): PromotionFilm | null {
  if (!event || event.kind !== 'promotion') return null;
  const day = parisDay(event.at);
  return FILMS.find((f) => f.toDivision === event.toDivision && f.date === day) ?? null;
}
