import { useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { CourseData } from '../../../shared/course';
import { useCourse } from '../../api/queries';
import { DataGate } from '../ui/DataGate';
import { Skeleton } from '../ui/Skeleton';
import { mountClub, mountPlayers } from './engine';

/** La course au classement : joueurs (?vue absent) ou forme du club (?vue=club), un écran chacun. */
export function CourseSection() {
  const course = useCourse();
  const [params] = useSearchParams();
  const club = params.get('vue') === 'club';
  return (
    <section id="course" className="fc-club-section" aria-label="Course au classement">
      <nav className="fc-tabs fc-tabs--sm fc-club-tabs" aria-label="Course">
        <Link to="/club/course" replace className={`fc-tab${club ? '' : ' is-active'}`} aria-current={club ? undefined : 'page'}>Joueurs</Link>
        <Link to="/club/course?vue=club" replace className={`fc-tab${club ? ' is-active' : ''}`} aria-current={club ? 'page' : undefined}>Forme du club</Link>
      </nav>
      <DataGate queries={[course]} skeleton={<Skeleton rows={[[[1], 520]]} />}>
        {() => course.data!.matches.length === 0
          ? <div className="fc-block fc-marine cr-empty">La course démarre au premier match synchronisé.</div>
          : club ? <ClubForm key="club" data={course.data!} /> : <PlayersRace key="players" data={course.data!} />}
      </DataGate>
    </section>
  );
}

function PlayersRace({ data }: { data: CourseData }) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const h = mountPlayers(ref.current!, data, { onOpenPlayer: (id) => navigate(`/joueurs/${id}`) });
    return () => h.destroy();
  }, [data, navigate]);
  return (
    <>
      <p className="cr-intro">Touche une courbe ou une photo pour ouvrir la fiche. « Équilibrées » retire ce que les bots ont marqué pour celui qui contrôlait l’équipe.</p>
      <div ref={ref} className="cr-frame" />
    </>
  );
}

function ClubForm({ data }: { data: CourseData }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = mountClub(ref.current!, data);
    return () => h.destroy();
  }, [data]);
  return (
    <>
      <p className="cr-intro">La courbe monte d’un cran à chaque victoire, descend à chaque défaite et reste à plat sur un nul.</p>
      <div ref={ref} className="cr-frame cr-frame--club" />
    </>
  );
}
