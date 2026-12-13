import { useEffect } from 'react';

/**
 * Effet « relief » de la maquette tribune : la carte touchée s'incline vers le doigt et son
 * portrait suit le mouvement. Un appui glissé ou maintenu n'ouvre pas la carte.
 * Rien si l'appareil réduit les animations.
 */
export function useRelief() {
  useEffect(() => {
    const low = window.matchMedia('(prefers-reduced-motion: reduce)');
    let card: HTMLElement | null = null;
    let press: { id: number; x: number; y: number; t: number; dragged: boolean } | null = null;
    let discard: HTMLElement | null = null;

    const leave = () => {
      card?.classList.remove('is-lit', 'is-held');
      card = null;
      press = null;
    };
    const tilt = (el: HTMLElement, x: number, y: number, held: boolean) => {
      if (el !== card) { leave(); card = el; }
      const r = el.getBoundingClientRect();
      const nx = Math.min(1, Math.max(0, (x - r.left) / r.width));
      const ny = Math.min(1, Math.max(0, (y - r.top) / r.height));
      const power = held ? 1 : 0.72;
      el.style.setProperty('--tilt-x', `${((0.5 - ny) * -4 * power).toFixed(2)}deg`);
      el.style.setProperty('--tilt-y', `${((0.5 - nx) * 4.6 * power).toFixed(2)}deg`);
      el.style.setProperty('--depth-x', `${((nx - 0.5) * 10 * power).toFixed(2)}px`);
      el.style.setProperty('--depth-y', `${((ny - 0.5) * 5 * power - (held ? 1 : 0)).toFixed(2)}px`);
      el.classList.add('is-lit');
      el.classList.toggle('is-held', held);
    };
    const down = (e: PointerEvent) => {
      discard = null;
      if (low.matches || e.button !== 0 || !e.isPrimary) return;
      const target = e.target as HTMLElement;
      const el = target.closest<HTMLElement>('.tb-relief');
      if (!el || target.closest('input,select,textarea')) return;
      tilt(el, e.clientX, e.clientY, true);
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dragged: false };
    };
    const move = (e: PointerEvent) => {
      if (!press || !card || e.pointerId !== press.id) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) press.dragged = true;
      tilt(card, e.clientX, e.clientY, true);
    };
    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (press.dragged || performance.now() - press.t > 450) discard = card;
      leave();
    };
    const click = (e: MouseEvent) => {
      if (discard && e.detail !== 0 && discard.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); }
      discard = null;
    };
    const opts = { passive: true } as const;
    document.addEventListener('pointerdown', down, opts);
    document.addEventListener('pointermove', move, opts);
    window.addEventListener('pointerup', up, opts);
    window.addEventListener('pointercancel', leave, opts);
    window.addEventListener('scroll', leave, opts);
    window.addEventListener('blur', leave);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', leave);
      window.removeEventListener('scroll', leave);
      window.removeEventListener('blur', leave);
      document.removeEventListener('click', click, true);
    };
  }, []);
}
