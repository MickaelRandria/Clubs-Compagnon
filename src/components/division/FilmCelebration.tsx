import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PromotionFilm } from './films';

// Film de montée en plein écran. Les navigateurs ne laissent partir le son qu'après un geste :
// à l'ouverture de l'app, un écran d'accroche demande un tap (la vidéo démarre dans ce même tap,
// sinon iOS la coupe). Rejouée depuis l'accueil, elle part directement : le tap a déjà eu lieu.

interface Props {
  film: PromotionFilm;
  /** true quand l'ouverture vient d'un tap (accueil, Club) : pas d'écran d'accroche. */
  autoplay: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onShare: () => void;
  shareLabel: string | null;
}

export function FilmCelebration({ film, autoplay, muted, onToggleMute, onClose, onShare, shareLabel }: Props) {
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>(autoplay ? 'play' : 'intro');
  const video = useRef<HTMLVideoElement>(null);

  const play = () => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    setPhase('play');
    void v.play().catch(() => {
      // Son refusé (geste trop ancien) : on relance en muet plutôt que de rester figé.
      v.muted = true;
      void v.play().catch(() => setPhase('intro'));
    });
  };

  // Ouverture par un tap : la lecture démarre tout de suite.
  useEffect(() => {
    if (autoplay) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (video.current) video.current.muted = muted;
  }, [muted]);

  return createPortal(
    <div className="fc-celeb fc-film" role="dialog" aria-modal="true" aria-label={film.title}>
      <video
        ref={video}
        className={`fc-film-video${phase !== 'intro' ? ' is-on' : ''}`}
        src={film.video}
        poster={film.poster}
        playsInline
        preload="auto"
        muted={muted}
        onEnded={() => setPhase('end')}
      />

      {phase === 'intro' && (
        <button type="button" className="fc-celeb-intro fc-film-intro" onClick={play} autoFocus>
          <span className="fc-film-poster" style={{ backgroundImage: `url(${film.poster})` }} aria-hidden="true" />
          <span className="fc-celeb-intro-kicker">Une nouvelle t'attend</span>
          <span className="fc-celeb-intro-btn">
            <span className="fc-celeb-intro-ripple" aria-hidden="true"><i /><i /></span>
            <span className="fc-celeb-intro-cta">Touche pour découvrir</span>
          </span>
          {muted ? (
            <span className="fc-celeb-intro-sound is-muted">Son coupé · réactive-le en haut à droite</span>
          ) : (
            <span className="fc-celeb-intro-sound">
              <svg className="fc-celeb-spk" viewBox="0 0 32 24" aria-hidden="true">
                <path className="body" d="M2 8h6l8-6v20l-8-6H2z" />
                <path className="w1" d="M20 8a5 5 0 0 1 0 8" />
                <path className="w2" d="M23.5 4.5a10 10 0 0 1 0 15" />
                <path className="w3" d="M27 1a15 15 0 0 1 0 22" />
              </svg>
              <span className="fc-celeb-eq" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</span>
              <span className="fc-celeb-intro-sound-txt"><b>Avec le son</b><small>Monte le volume</small></span>
            </span>
          )}
        </button>
      )}

      {phase === 'end' && (
        <div className="fc-film-end">
          <button type="button" className="fc-film-cta" onClick={onShare} aria-live="polite">{shareLabel ?? 'Partager la vidéo'}</button>
          <div className="fc-film-row">
            <button type="button" className="fc-film-ghost" onClick={play}>Revoir</button>
            <button type="button" className="fc-film-ghost" onClick={onClose}>Continuer</button>
          </div>
        </div>
      )}

      <div className="fc-celeb-tools">
        <button type="button" onClick={onToggleMute} aria-pressed={!muted}>{muted ? 'Son coupé' : 'Son'}</button>
        <button type="button" onClick={onClose}>{phase === 'play' ? 'Passer' : 'Fermer'}</button>
      </div>
    </div>,
    document.body,
  );
}
