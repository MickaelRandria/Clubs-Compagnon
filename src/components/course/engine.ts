// Moteur de la course au classement (/club/course), validé en maquette le 13/12/2026.
//
// Deux écrans : la course des joueurs (courbes ou barres, stats EA ou équilibrées) et la forme du club
// (une courbe qui monte sur les victoires et descend sur les défaites). Le rendu est fait à la main dans
// le DOM et le SVG, dans une seule boucle requestAnimationFrame par écran : React ne fait que monter et
// démonter (voir CourseSection). Toutes les classes commencent par `cr-` pour ne rien heurter dans l'app.
//
// Le rôle « Tout » : un joueur contrôle parfois toute l'équipe, bots compris. EA lui verse alors les buts
// et passes D. de ses bots. Le mode « Équilibrées » ramène chacun de ses matchs aux commandes à son rythme
// sans commandes (coefficient par joueur, moyenne du club s'il a moins de 20 matchs sans commandes).

import type { CourseData, CourseLine } from '../../../shared/course';
import { initials, photoOf } from '../../lib/player-photos';

type Res = 'w' | 'd' | 'l';
type Cum = (number | null)[][];
interface Ev { k: number; i: number; text: string }
interface Group { key: number; a: number; b: number; label: string; short: string }
interface Series { label: string; color: string; av: string; badge?: string; a?: number; b?: number }
interface Data { cum: Cum; ev: Ev[]; G?: Group[] }
interface M { id: number; date: string; opp: string; gf: number; ga: number; r: Res; po: boolean; ctrl: number; quit: boolean; lines: CourseLine[] }
interface Hit { i: number; k: number }
interface Renderer {
  reset(keep?: boolean): void;
  frame(dt: number, D: Data): void;
  jump?(): void;
  morph?(prev: Data): void;
  destroy?(): void;
  focus?(): void;
}
interface AppState {
  t: number; playing: boolean; speed: number; settle: number; visible: boolean;
  m: string; view: string; bal: boolean; grp: string;
}
type RendererFactory = (viz: HTMLElement, app: AppState, api: { pick(hit: Hit): void }) => Renderer;
export interface CourseHandle { destroy(): void }
export interface CourseOptions { onOpenPlayer?(memberId: number): void }

const BASE = 190;
const MINM = 10;
const MET: Record<string, string> = { goals: 'Buts', assists: 'Passes D.', combined: 'Buts + PD', winpct: '% Victoires' };
const UNIT: Record<string, string> = { goals: 'buts', assists: 'PD', combined: 'B+PD' };
const RATIO = (m: string) => m === 'winpct';
const COLORS = ['#ffd24a', '#6ce3ff', '#ff6b8a', '#9dff7a', '#c59bff', '#ff9f43', '#4dd2c0', '#f2f2f2', '#7aa2ff', '#ffb3e6'];
const GCOL = ['#7cc8ff', '#ffd24a', '#9dff7a', '#ff9f43', '#c59bff', '#ff6b8a', '#4dd2c0', '#f2f2f2', '#7aa2ff'];
const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOL = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const PAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 6.5h10.8a4.6 4.6 0 0 1 4.5 5.4l-.8 4.7a2.6 2.6 0 0 1-4.6 1.2L14.8 15H9.2l-1.7 2.8a2.6 2.6 0 0 1-4.6-1.2l-.8-4.7a4.6 4.6 0 0 1 4.5-5.4z" fill="currentColor"/><path d="M7.4 9.3v3.6M5.6 11.1h3.6" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/><circle cx="16.3" cy="10" r="1.15" fill="#fff"/><circle cx="18.2" cy="12.2" r="1.15" fill="#fff"/></svg>';
const PARIS = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const day = (s: string) => { const [d] = s.split(' '); const [, m, dd] = d.split('-'); return `${+dd} ${MO[+m - 1]}`; };
const fmt = (s: string) => `${day(s)} · ${s.slice(11, 16)}`;
const sm = (x: number) => x * x * (3 - 2 * x);
const dec = (x: number) => x.toFixed(2).replace('.', ',');
const dec1 = (x: number) => x.toFixed(1).replace('.', ',');
const pct = (x: number) => `${Math.round(x * 100)} %`;
const sign = (v: number) => (v > 0 ? '+' : '') + v;
type Cached = HTMLElement & { _t?: string; _h?: string };
const set = (el: Element, txt: unknown) => { const e = el as Cached, s = String(txt); if (e._t !== s) { e._t = s; e.textContent = s; } };
const html = (el: Element, h: string) => { const e = el as Cached; if (e._h !== h) { e._h = h; e.innerHTML = h; } };
const STEP = (r: Res) => (r === 'w' ? 1 : r === 'l' ? -1 : 0);
const nice = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)), n = x / p; return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p); };
const valsAt = (cum: Cum, t: number, N: number) => {
  const k = Math.max(0, Math.min(N - 1, Math.floor(t))), f = sm(Math.max(0, Math.min(1, t - k))), a = cum[k], b = cum[k + 1];
  return a.map((v, i) => (v == null ? b[i] : b[i] == null ? v : v + (b[i]! - v) * f));
};
const mixCum = (A: Cum, B: Cum, e: number): Cum => B.map((r, k) => r.map((v, i) => { const f = A[k][i]; return v == null || f == null ? v : f + (v - f) * e; }));
const slow = (ev: Ev[], t: number) => { let s = 1; for (const e of ev) { const d = (t - (e.k - 0.5)) / 1.3, f = 1 - 0.7 * Math.exp(-d * d); if (f < s) s = f; } return s; };
const toast = (el: HTMLElement, text: string) => {
  el.textContent = text;
  el.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 1900 });
};
const seg = (name: string, items: [string, string][], cur: string, label: string) =>
  `<div class="cr-seg" role="group" aria-label="${label}">${items.map(([k, v]) => `<button type="button" data-${name}="${k}" aria-pressed="${k === cur}">${v}</button>`).join('')}</div>`;

/** Tout ce qui se calcule une fois pour une saison donnée. */
function buildModel(data: CourseData) {
  const MATCHES: M[] = data.matches.map((x) => ({
    id: x.id, date: PARIS.format(new Date(x.playedAt)).replace(',', ''), opp: x.opponent, gf: x.goalsFor, ga: x.goalsAgainst,
    r: x.result === 'win' ? 'w' : x.result === 'loss' ? 'l' : 'd', po: x.type === 'playoff', ctrl: x.controller, quit: x.opponentQuit, lines: x.lines,
  }));
  const N = MATCHES.length, P = data.players.length;
  // Les couleurs les plus lisibles vont à ceux qui ont le plus joué.
  const played = new Array(P).fill(0);
  for (const x of MATCHES) for (const [i] of x.lines) played[i]++;
  const COL: string[] = [];
  [...Array(P).keys()].sort((a, b) => played[b] - played[a]).forEach((i, r) => { COL[i] = COLORS[r % COLORS.length]; });
  const TEAM = data.players.map((p) => ({ g: p.gamertag, img: photoOf(p.gamertag), memberId: p.memberId }));
  const avatar = (i: number, c = '') => TEAM[i].img
    ? `<span class="cr-av ${c}"><img src="${esc(TEAM[i].img)}" alt=""></span>`
    : `<span class="cr-av cr-ini ${c}">${esc(initials(TEAM[i].g))}</span>`;

  // Contrôle de l'équipe
  const blank = () => ({ m: 0, g: 0, a: 0, w: 0, pa: 0, pm: 0, sh: 0 });
  const CT = TEAM.map(() => ({ m: 0, c: 0, C: blank(), S: blank() }));
  for (const x of MATCHES) for (const [i, g, a, pa, pm, sh] of x.lines) {
    const s = CT[i], z = x.ctrl === i ? s.C : s.S;
    s.m++; if (x.ctrl === i) s.c++;
    z.m++; z.g += g; z.a += a; z.w += x.r === 'w' ? 1 : 0; z.pa += pa; z.pm += pm; z.sh += sh;
  }
  const coef = (sS: number, nS: number, sC: number, nC: number) => (sC > 0 && nS > 0 ? Math.min(1, sS / nS / (sC / nC)) : 1);
  const pool = CT.filter((s) => s.c >= 20 && s.S.m >= 20), sum = (f: (s: (typeof CT)[number]) => number) => pool.reduce((t, s) => t + f(s), 0);
  const PK = { g: coef(sum((s) => s.S.g), sum((s) => s.S.m), sum((s) => s.C.g), sum((s) => s.C.m)), a: coef(sum((s) => s.S.a), sum((s) => s.S.m), sum((s) => s.C.a), sum((s) => s.C.m)) };
  const ONE = { g: 1, a: 1 };
  const K = CT.map((s) => (!s.c ? ONE : s.S.m >= 20 ? { g: coef(s.S.g, s.S.m, s.C.g, s.C.m), a: coef(s.S.a, s.S.m, s.C.a, s.C.m) } : PK));
  const BYC = [...Array(P).keys()].filter((i) => CT[i].c).sort((a, b) => CT[b].c - CT[a].c), MOST = BYC.length ? BYC[0] : -1;
  const STRIP = BYC.filter((i) => CT[i].c >= 20);
  const pad = (i: number) => (CT[i].c ? `<i class="cr-pad${i === MOST ? ' is-most' : ''}" title="${esc(TEAM[i].g)} a contrôlé l'équipe dans ${CT[i].c} matchs">${PAD}</i>` : '');
  const PF = TEAM.map(() => ({ c: [0], cw: [0], s: [0], sw: [0] }));
  for (const x of MATCHES) PF.forEach((f, i) => {
    const on = x.lines.some((p) => p[0] === i), isC = x.ctrl === i, w = x.r === 'w', L = (a: number[]) => a[a.length - 1];
    f.c.push(L(f.c) + (on && isC ? 1 : 0)); f.cw.push(L(f.cw) + (on && isC && w ? 1 : 0));
    f.s.push(L(f.s) + (on && !isC ? 1 : 0)); f.sw.push(L(f.sw) + (on && !isC && w ? 1 : 0));
  });

  // Cumuls des joueurs
  const pcache: Record<string, Data> = {};
  const pcalc = (m: string, bal: boolean): Data => {
    const key = `${m}|${bal}`;
    if (pcache[key]) return pcache[key];
    const R = RATIO(m), cum: Cum = [TEAM.map(() => (R ? null : 0))], w = new Array(P).fill(0), n = new Array(P).fill(0), acc = new Array(P).fill(0);
    for (const x of MATCHES) {
      for (const [i, g, a] of x.lines) {
        const k = bal && x.ctrl === i ? K[i] : ONE;
        n[i]++; if (x.r === 'w') w[i]++;
        acc[i] += m === 'goals' ? g * k.g : m === 'assists' ? a * k.a : g * k.g + a * k.a;
      }
      cum.push(R ? n.map((nn, i) => (nn >= MINM ? (w[i] / nn) * 100 : null)) : acc.slice());
    }
    const ev: Ev[] = [];
    if (!R) {
      let lead = -1;
      for (let k = 1; k <= N; k++) {
        const r = cum[k].map((v) => Math.round(v ?? 0)), mx = Math.max(...r), top = r.flatMap((v, i) => (v === mx ? [i] : []));
        if (mx > 0 && top.length === 1) { if (lead !== -1 && lead !== top[0]) ev.push({ k, i: top[0], text: `${TEAM[top[0]].g} passe devant` }); lead = top[0]; }
      }
    }
    return (pcache[key] = { cum, ev });
  };

  // Club : périodes et séries
  const RES = MATCHES.map((x) => x.r);
  const POk = MATCHES.flatMap((x, j) => (x.po ? [j + 1] : []));
  const PO = POk.length ? { a: POk[0], b: POk[POk.length - 1] } : null;
  // Une soirée qui déborde après minuit compte pour la veille.
  const dayOf = (s: string) => { const d = new Date(`${s.replace(' ', 'T')}:00Z`); d.setUTCHours(d.getUTCHours() - 6); return d; };
  const monday = (d: Date) => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };
  const dlab = (d: Date) => `${d.getUTCDate()} ${MO[d.getUTCMonth()]}`;
  const gcache: Record<string, Group[]> = {};
  const groups = (kind: string): Group[] => {
    if (gcache[kind]) return gcache[kind];
    const G: Group[] = [];
    if (!N) return (gcache[kind] = G);
    const first = monday(dayOf(MATCHES[0].date));
    MATCHES.forEach((x, j) => {
      const d = dayOf(x.date);
      let key: number, start: Date | null = null;
      if (kind === 'month') key = d.getUTCFullYear() * 12 + d.getUTCMonth();
      else {
        const w = Math.floor((monday(d).getTime() - first.getTime()) / (7 * 864e5)), u = kind === 'week' ? w : Math.floor(w / 2);
        key = u; start = new Date(first.getTime() + (kind === 'week' ? u : u * 2) * 7 * 864e5);
      }
      const last = G[G.length - 1];
      if (last && last.key === key) { last.b = j + 1; return; }
      let label: string, short: string;
      if (!start) { label = MOL[d.getUTCMonth()]; short = MO[d.getUTCMonth()]; }
      else if (kind === 'week') { label = `Sem. du ${dlab(start)}`; short = `${start.getUTCDate()}/${start.getUTCMonth() + 1}`; }
      else { label = `${dlab(start)} → ${dlab(new Date(start.getTime() + 13 * 864e5))}`; short = `${start.getUTCDate()}/${start.getUTCMonth() + 1}`; }
      G.push({ key, a: j + 1, b: j + 1, label, short });
    });
    return (gcache[kind] = G);
  };
  const STREAKS: { r: Res; a: number; b: number }[] = [];
  for (let j = 0; j < N;) {
    const r = RES[j]; let e = j;
    while (e + 1 < N && RES[e + 1] === r) e++;
    const len = e - j + 1;
    if ((r === 'w' && len >= 5) || (r === 'l' && len >= 4)) STREAKS.push({ r, a: j + 1, b: e + 1 });
    j = e + 1;
  }
  const ccache: Record<string, Data> = {};
  const cdata = (app: AppState): Data => {
    const key = `${app.m}|${app.grp}`;
    if (ccache[key]) return ccache[key];
    const G = groups(app.grp);
    if (app.m === 'saison') {
      const cum: Cum = [[0]]; let s = 0;
      for (const r of RES) { s += STEP(r); cum.push([s]); }
      const ev = STREAKS.map((z) => ({ k: z.a + (z.r === 'w' ? 4 : 3), i: 0, text: z.r === 'w' ? '5 victoires de suite' : '4 défaites de suite' }));
      return (ccache[key] = { cum, ev, G });
    }
    const cum: Cum = [];
    for (let k = 0; k <= N; k++) cum.push(G.map((g) => {
      if (k < g.a - 1) return null;
      let s = 0; for (let j = g.a; j <= Math.min(k, g.b); j++) s += STEP(RES[j - 1]);
      return s;
    }));
    const ev = G.slice(1).map((g, j) => ({ k: g.a, i: j + 1, text: `C’est parti : ${g.label}` }));
    return (ccache[key] = { cum, ev, G });
  };
  const span = (a: number, b: number) => {
    const s = { a, b, n: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, sc: new Array(P).fill(0), ct: new Array(P + 1).fill(0), bs: 0 };
    let run = 0;
    for (let k = a; k <= b; k++) {
      const x = MATCHES[k - 1];
      s.n++; s[x.r]++; s.gf += x.gf; s.ga += x.ga;
      for (const [i, g] of x.lines) s.sc[i] += g;
      s.ct[x.ctrl < 0 ? P : x.ctrl]++;
      run = x.r === 'w' ? run + 1 : 0; s.bs = Math.max(s.bs, run);
    }
    return s;
  };

  return { MATCHES, N, P, TEAM, COL, avatar, CT, K, BYC, MOST, STRIP, pad, PF, pcalc, PO, groups, STREAKS, cdata, span };
}
type Model = ReturnType<typeof buildModel>;

interface AppConfig {
  title: string;
  views?: [string, string][];
  chips: [string, string][];
  grp?: string;
  opts?: string;
  remountOnChip?: boolean;
  data(app: AppState): Data;
  renderer(app: AppState): RendererFactory;
  sheet(hit: Hit, app: AppState): string;
  after?(app: AppState, root: HTMLElement): void;
  onGoto?(memberId: number): void;
}

/** Un écran : barre de mesures, zone de rendu, lecteur (lecture, ±5, vitesse, fin, curseur) et fiche. */
function App(root: HTMLElement, md: Model, cfg: AppConfig): CourseHandle {
  const { N, MATCHES, TEAM, MOST } = md;
  root.innerHTML = `<div class="cr-app"><div class="cr-top"><strong>${cfg.title}</strong>${cfg.views ? seg('view', cfg.views, cfg.views[0][0], 'Affichage') : ''}</div>
  <div class="cr-chips" role="group" aria-label="Mesure" style="--n:${cfg.chips.length}">${cfg.chips.map(([k, v], j) => `<button type="button" data-m="${k}" aria-pressed="${j === 0}">${v}</button>`).join('')}</div>
  ${cfg.opts ?? ''}<div class="cr-viz"></div>
  <div class="cr-deck"><div class="cr-when"><b></b><span></span></div><input type="range" class="cr-seek" min="0" max="${N}" step="0.01" value="0" aria-label="Avancer dans la saison"><div class="cr-tr"><button type="button" data-a="back">−5</button><button type="button" data-a="play" class="cr-pri">Lecture</button><button type="button" data-a="fwd">+5</button><button type="button" data-a="speed">×1</button><button type="button" data-a="end">Fin</button></div><div class="cr-foot"><span class="cr-fs"></span><span class="cr-fcx" hidden><i class="cr-pad">${PAD}</i><b></b></span></div></div>
  <div class="cr-scrim" hidden></div><section class="cr-sheet" role="dialog" aria-modal="true" aria-label="Fiche" hidden></section></div>`;
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as T;
  const ui = {
    viz: q('.cr-viz'), when: q('.cr-when b'), count: q('.cr-when span'), seek: q<HTMLInputElement>('.cr-seek'), play: q('[data-a=play]'),
    fs: q('.cr-fs'), fc: q('.cr-fcx'), fcp: q('.cr-fcx .cr-pad'), fcb: q('.cr-fcx b'), sheet: q('.cr-sheet'), scrim: q('.cr-scrim'),
  };
  const app: AppState = { t: 0, playing: false, speed: 1, settle: 2, visible: false, m: cfg.chips[0][0], view: cfg.views ? cfg.views[0][0] : 'lines', bal: false, grp: cfg.grp ?? 'week' };
  let D: Data = cfg.data(app), R: Renderer | null = null, raf = 0, last: number | null = null, started = false, dead = false;

  const sync = () => set(ui.play, app.playing ? 'Pause' : app.t >= N - 0.001 ? 'Rejouer' : 'Lecture');
  const loop = (now: number) => {
    raf = 0;
    if (dead) return;
    const dt = last === null ? 16 : Math.min(64, now - last);
    last = now;
    if (app.visible && (app.playing || app.settle > 0)) { tick(dt); raf = requestAnimationFrame(loop); } else last = null;
  };
  const wake = () => { if (!raf && !dead) { last = null; raf = requestAnimationFrame(loop); } };
  const deck = () => {
    if (!N) return;
    const cur = Math.max(1, Math.min(N, Math.round(app.t))), m = MATCHES[cur - 1];
    set(ui.when, fmt(m.date)); set(ui.count, `Match ${cur} / ${N}`);
    if (document.activeElement !== ui.seek) ui.seek.value = String(app.t);
    set(ui.fs, `${m.gf} – ${m.ga} ${m.opp}${m.quit ? ' (abandon)' : ''}`);
    ui.fc.hidden = m.ctrl < 0;
    if (m.ctrl >= 0) { set(ui.fcb, TEAM[m.ctrl].g); ui.fcp.classList.toggle('is-most', m.ctrl === MOST); }
  };
  const tick = (dt: number) => {
    if (app.playing) { app.t += (dt * app.speed / BASE) * slow(D.ev, app.t); if (app.t >= N) { app.t = N; app.playing = false; sync(); } } else app.settle--;
    R!.frame(dt, D); deck(); cfg.after?.(app, root);
  };
  const seekTo = (t: number) => { app.t = Math.max(0, Math.min(N, t)); R?.jump?.(); };
  const mount = () => { R?.destroy?.(); R = cfg.renderer(app)(ui.viz, app, { pick: open }); R.reset(); app.settle = Math.max(app.settle, 4); wake(); };
  function open(hit: Hit) {
    const h = cfg.sheet(hit, app);
    if (!h) return;
    app.playing = false; sync();
    ui.sheet.innerHTML = h; ui.sheet.hidden = false; ui.scrim.hidden = false;
    (ui.sheet.querySelector('.cr-x') as HTMLElement | null)?.focus();
    if (!reduce()) ui.sheet.animate([{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
    app.settle = 2; wake();
  }
  const close = () => { if (ui.sheet.hidden) return; ui.sheet.hidden = true; ui.scrim.hidden = true; R?.focus?.(); };
  const press = (b: HTMLElement) => b.parentElement!.querySelectorAll('button').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const onClick = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || !root.contains(b)) return;
    const d = b.dataset;
    if (d.goto) { close(); cfg.onGoto?.(Number(d.goto)); return; }
    if (b.classList.contains('cr-x')) { close(); return; }
    if (d.pick) { open({ i: Number(d.pick), k: Math.max(1, Math.round(app.t)) }); return; }
    if (d.m && d.m !== app.m) { press(b); app.m = d.m; D = cfg.data(app); app.t = 0; if (cfg.remountOnChip) mount(); else R!.reset(); app.playing = !reduce(); }
    if (d.view && d.view !== app.view) { press(b); app.view = d.view; mount(); }
    if (d.bal && (d.bal === '1') !== app.bal) { press(b); app.bal = d.bal === '1'; const prev = D; D = cfg.data(app); if (R!.morph) R!.morph(prev); else R!.reset(); }
    if (d.grp && d.grp !== app.grp) { press(b); app.grp = d.grp; D = cfg.data(app); R!.reset(); }
    const a = d.a;
    if (a === 'play') { if (app.t >= N - 0.001) seekTo(0); app.playing = !app.playing; }
    if (a === 'back' || a === 'fwd') seekTo(app.t + (a === 'fwd' ? 5 : -5));
    if (a === 'end') { seekTo(N); app.playing = false; }
    if (a === 'speed') { app.speed = ({ 1: 2, 2: 4, 4: 0.5, 0.5: 1 } as Record<number, number>)[app.speed]; set(b, `×${String(app.speed).replace('.', ',')}`); }
    app.settle = 60; wake(); sync();
  };
  const onSeek = () => { app.playing = false; seekTo(Number(ui.seek.value)); app.settle = 60; wake(); sync(); };
  ui.scrim.addEventListener('click', close);
  root.addEventListener('keydown', onKey);
  root.addEventListener('click', onClick);
  ui.seek.addEventListener('input', onSeek);
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      app.visible = e.isIntersecting;
      if (app.visible && !started) { started = true; app.playing = !reduce() && N > 0; sync(); }
      if (app.visible) { app.settle = Math.max(app.settle, 2); wake(); }
    }
  }, { threshold: 0.35 });
  io.observe(root);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);
  mount();
  return {
    destroy() {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect(); R?.destroy?.();
      document.removeEventListener('visibilitychange', onVis);
      root.removeEventListener('keydown', onKey); root.removeEventListener('click', onClick);
      root.innerHTML = '';
    },
  };
}

interface LinesOpts {
  topN: number;
  hint: string;
  marks?: boolean;
  local?: boolean;
  ratio?(app: AppState): boolean;
  signed?(app: AppState): boolean;
  xmax?(D: Data): number;
  series(app: AppState): Series[];
  ghost?(app: AppState): { cum: Cum; ids: number[] } | null;
  width?(i: number, order: number[], shown: number[]): number;
  header(vals: (number | null)[], order: number[], app: AppState, D: Data): { tag: string; name: string; val: string };
}

/** Courbes : joueurs (abscisse = saison) ou périodes du club superposées (`local` : chaque série repart de zéro). */
function LinesR(md: Model, o: LinesOpts): RendererFactory {
  const { N, MATCHES } = md;
  return (viz, app, api) => {
    viz.innerHTML = `<div class="cr-lhead"><span class="cr-lt">En tête</span><b class="cr-ln"></b><span class="cr-lv"></span></div>
    <div class="cr-plot"><svg class="cr-ls" aria-hidden="true"><g class="cr-grid"></g><g class="cr-marks"></g><g class="cr-ghosts"></g><g class="cr-paths"></g><g class="cr-links"></g><g class="cr-heads"></g></svg><div class="cr-tags"></div><div class="cr-toast" role="status"></div><span class="cr-hint">${o.hint}</span></div>`;
    const q = (s: string) => viz.querySelector(s) as HTMLElement;
    const plot = q('.cr-plot'), svg = q('.cr-ls'), grid = q('.cr-grid'), marks = q('.cr-marks'), ghosts = q('.cr-ghosts'), links = q('.cr-links'), toastEl = q('.cr-toast'), tagsEl = q('.cr-tags'), hint = q('.cr-hint');
    const L = { ln: q('.cr-ln'), lv: q('.cr-lv'), lt: q('.cr-lt') };
    let W = 300, HH = 400, S: Series[] = [], paths: SVGPathElement[] = [], heads: SVGCircleElement[] = [], tags: { el: HTMLButtonElement; em: HTMLElement }[] = [];
    let order: number[] = [], ymax = 4, ymin = 0, ty: number[] = [], prevT = 0, from: Data | null = null, mix0 = 0, C: Cum | null = null;
    let G: { pl: number; pr: number; xm: number; Y(v: number): number } | null = null;
    const ro = new ResizeObserver(() => { W = plot.clientWidth; HH = plot.clientHeight; svg.setAttribute('viewBox', `0 0 ${W} ${HH}`); app.settle = Math.max(app.settle, 2); });
    ro.observe(plot);
    const r: Renderer = {
      reset(keep) {
        S = o.series(app);
        q('.cr-paths').innerHTML = S.map((s) => `<path fill="none" stroke="${s.color}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
        q('.cr-heads').innerHTML = S.map((s) => `<circle r="3.5" fill="${s.color}"/>`).join('');
        tagsEl.innerHTML = S.map((s, i) => `<button type="button" class="cr-ltag" data-i="${i}" style="--c:${s.color}" aria-label="Fiche ${esc(s.label)}">${s.av}<span><b>${esc(s.label)}</b><em>0</em></span>${s.badge ?? ''}</button>`).join('');
        paths = [...q('.cr-paths').children] as SVGPathElement[];
        heads = [...q('.cr-heads').children] as SVGCircleElement[];
        tags = ([...tagsEl.children] as HTMLButtonElement[]).map((el) => ({ el, em: el.querySelector('em')! }));
        order = [...S.keys()]; ty = []; prevT = app.t;
        if (keep !== true) { ymax = 4; ymin = 0; from = null; }
        app.settle = Math.max(app.settle, 4);
      },
      morph(prev) { from = prev; mix0 = performance.now(); r.reset(true); },
      jump() { prevT = app.t; },
      destroy() { ro.disconnect(); },
      focus() { (tagsEl.querySelector('.cr-ltag') as HTMLElement | null)?.focus(); },
      frame(dt, D) {
        const t = app.t, n = S.length, isR = !!o.ratio?.(app), signed = !!o.signed?.(app), ease = (x: number) => (reduce() ? 1 : 1 - Math.exp(-dt / x));
        let e = 1;
        if (from) { e = sm(Math.min(1, (performance.now() - mix0) / 650)); if (e >= 1) from = null; else app.settle = Math.max(app.settle, 2); }
        const CC = from ? mixCum(from.cum, D.cum, e) : D.cum;
        C = CC;
        const vals = valsAt(CC, t, N), num = (v: number | null) => (v == null ? -Infinity : v), idx: number[] = [];
        order.forEach((i, k) => { idx[i] = k; });
        order = [...order].sort((a, b) => num(vals[b]) - num(vals[a]) || idx[a] - idx[b]);
        const shown = order.slice(0, o.topN).filter((i) => vals[i] != null);
        const GH = o.ghost?.(app) ?? null, gids = GH ? GH.ids.filter((i) => shown.includes(i)) : [];
        const kk = Math.min(N, Math.floor(t));
        let mx = -Infinity, mn = Infinity;
        const scan = (cum: Cum, ids: number[]) => { for (let k = 0; k <= kk; k++) for (const i of ids) { const v = cum[k][i]; if (v != null) { if (v > mx) mx = v; if (v < mn) mn = v; } } };
        scan(CC, isR ? shown : [...S.keys()]);
        for (const i of shown) { mx = Math.max(mx, vals[i]!); mn = Math.min(mn, vals[i]!); }
        const gv = GH ? valsAt(GH.cum, t, N) : null;
        if (GH && gv) { scan(GH.cum, gids); for (const i of gids) mx = Math.max(mx, gv[i]!); }
        if (!Number.isFinite(mx)) { mx = isR ? 60 : 4; mn = isR ? 40 : 0; }
        const tmax = isR ? Math.min(100, mx + 3) : Math.max(4, mx * 1.12), tmin = isR ? Math.max(0, mn - 3) : mn < 0 ? mn * 1.15 - 1 : 0;
        ymax += (tmax - ymax) * ease(320); ymin += (tmin - ymin) * ease(320);
        if (ymax < mx) ymax = mx;
        if (ymin > mn) ymin = mn;
        const local = !!o.local, pl = 34, pr = 124, pt = 14, pb = 24, xm = local && o.xmax ? o.xmax(D) : Math.max(16, t);
        const X = (k: number) => pl + (k / xm) * (W - pl - pr), Y = (v: number) => pt + (1 - (v - ymin) / (ymax - ymin || 1)) * (HH - pt - pb);
        const xk = (i: number, k: number) => (local ? X(Math.min(k, S[i].b!) - (S[i].a! - 1)) : X(k));
        G = { pl, pr, xm, Y };
        const st = nice((ymax - ymin) / 4);
        let g = '';
        for (let v = Math.ceil(ymin / st) * st; v <= ymax + 1e-9; v += st) {
          const y = Y(v).toFixed(1);
          g += `<line${v === 0 && ymin < 0 ? ' class="cr-zero"' : ''} x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end">${isR ? `${Math.round(v)}%` : (ymin < 0 && v > 0 ? '+' : '') + Math.round(v)}</text>`;
        }
        if (local) g += `<text class="cr-xl" x="${pl}" y="${HH - 6}">match 1</text><text class="cr-xl" x="${W - pr}" y="${HH - 6}" text-anchor="end">${xm} matchs</text>`;
        else if (N) {
          const cur = MATCHES[Math.max(0, Math.min(N - 1, Math.round(t) - 1))];
          g += `<text class="cr-xl" x="${pl}" y="${HH - 6}">${day(MATCHES[0].date)}</text>`;
          if (X(t) - pl > 70) g += `<text class="cr-xl" x="${X(t).toFixed(1)}" y="${HH - 6}" text-anchor="end">${day(cur.date)}</text>`;
        }
        grid.innerHTML = g;
        marks.innerHTML = o.marks ? D.ev.filter((ev) => ev.k <= t).map((ev) => `<line class="cr-mk" x1="${X(ev.k).toFixed(1)}" x2="${X(ev.k).toFixed(1)}" y1="${pt}" y2="${HH - pb}" stroke="${S[ev.i].color}"/>`).join('') : '';
        const k0 = Math.floor(t), hx: number[] = [], hy: number[] = [];
        for (let i = 0; i < n; i++) {
          const end = local ? Math.min(k0, S[i].b!) : Math.min(k0, N);
          let d = '', on0 = false;
          for (let k = 0; k <= end; k++) { const v = CC[k][i]; if (v == null) continue; d += `${on0 ? 'L' : 'M'}${xk(i, k).toFixed(1)} ${Y(v).toFixed(1)}`; on0 = true; }
          if (vals[i] != null && (!local || t < S[i].b!)) { d += `${on0 ? 'L' : 'M'}${xk(i, t).toFixed(1)} ${Y(vals[i]!).toFixed(1)}`; on0 = true; }
          const on = shown.includes(i), p = paths[i];
          p.setAttribute('d', on0 ? d : '');
          p.setAttribute('stroke-width', String(o.width ? o.width(i, order, shown) : i === order[0] && mx > 0 ? 3.4 : on ? 2.2 : 1.4));
          p.setAttribute('opacity', on ? '1' : '.2');
          hx[i] = xk(i, local ? Math.min(t, S[i].b!) : t); hy[i] = vals[i] == null ? 0 : Y(vals[i]!);
          heads[i].setAttribute('cx', hx[i].toFixed(1)); heads[i].setAttribute('cy', hy[i].toFixed(1)); heads[i].setAttribute('opacity', on ? '1' : '0');
        }
        if (shown.length && paths[shown[0]].nextSibling) paths[shown[0]].parentNode!.appendChild(paths[shown[0]]);
        // Écart grisé entre la courbe EA (pointillés) et la courbe équilibrée.
        let gh = '';
        if (GH && gv) for (const i of gids) {
          const ea: string[] = [], bl: string[] = [];
          for (let k = 0; k <= k0 && k <= N; k++) { ea.push(`${X(k).toFixed(1)} ${Y(GH.cum[k][i]!).toFixed(1)}`); bl.push(`${X(k).toFixed(1)} ${Y(CC[k][i]!).toFixed(1)}`); }
          ea.push(`${X(t).toFixed(1)} ${Y(gv[i]!).toFixed(1)}`); bl.push(`${X(t).toFixed(1)} ${Y(vals[i]!).toFixed(1)}`);
          const c = S[i].color, op = from ? e : 1;
          gh += `<g opacity="${op.toFixed(2)}"><path d="M${ea.join('L')}L${bl.reverse().join('L')}Z" fill="${c}" fill-opacity=".16"/><path d="M${ea.join('L')}" fill="none" stroke="${c}" stroke-width="1.6" stroke-dasharray="4 4"/>${gv[i]! - vals[i]! >= 1 ? `<text class="cr-gl" x="${(X(t) - 6).toFixed(1)}" y="${(Y(gv[i]!) - 7).toFixed(1)}" text-anchor="end" fill="${c}">EA ${Math.round(gv[i]!)}</text>` : ''}</g>`;
        }
        ghosts.innerHTML = gh;
        const m = shown.length, want = shown.map((i) => hy[i] - 17), GAP = 36, lo = pt - 8, hi = HH - pb - 30;
        for (let k = 0; k < m; k++) want[k] = Math.max(want[k], k ? want[k - 1] + GAP : lo);
        for (let k = m - 1; k >= 0; k--) want[k] = Math.min(want[k], k < m - 1 ? want[k + 1] - GAP : hi);
        const a = ease(120);
        let lk = '', moving = Math.abs(tmax - ymax) > 0.05 || Math.abs(tmin - ymin) > 0.05;
        tags.forEach((tg, i) => {
          const k = shown.indexOf(i), on = k >= 0;
          if (on) { ty[i] = ty[i] === undefined ? want[k] : ty[i] + (want[k] - ty[i]) * a; if (Math.abs(want[k] - ty[i]) > 0.5) moving = true; }
          tg.el.style.transform = `translate3d(${W - pr + 12}px,${(ty[i] || 0).toFixed(1)}px,0)`;
          tg.el.style.opacity = on ? '1' : '0'; tg.el.tabIndex = on ? 0 : -1;
          const v = vals[i];
          if (v != null) set(tg.em, isR ? `${Math.round(v)}%` : signed ? sign(Math.round(v)) : Math.round(v));
          if (on) lk += `<path d="M${(hx[i] + 4).toFixed(1)} ${hy[i].toFixed(1)}L${W - pr + 10} ${(ty[i] + 17).toFixed(1)}" stroke="${S[i].color}" stroke-opacity=".55" fill="none"/>`;
        });
        links.innerHTML = lk;
        if (moving && !app.playing) app.settle = Math.max(app.settle, 2);
        const h = o.header(vals, order, app, D);
        set(L.lt, h.tag); set(L.ln, h.name); set(L.lv, h.val);
        const ev = D.ev.find((x) => x.k > prevT && x.k <= t);
        if (ev && app.playing && !reduce()) toast(toastEl, ev.text);
        prevT = t;
        hint.style.opacity = app.playing || t < 1 ? '0' : '1';
      },
    };
    plot.addEventListener('click', (e) => {
      const tag = (e.target as HTMLElement).closest('.cr-ltag') as HTMLElement | null;
      if (tag) { api.pick({ i: Number(tag.dataset.i), k: Math.max(1, Math.round(app.t)) }); return; }
      if (!G || !C || app.t < 1) return;
      const b = plot.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      const j = ((x - G.pl) / (W - G.pl - G.pr)) * G.xm;
      if (j < 0) return;
      let best = -1, bd = 1e9;
      for (const i of order.slice(0, o.topN)) {
        if (o.local && S[i].a! - 1 > app.t) continue;
        const k = o.local ? Math.min(S[i].a! - 1 + j, S[i].b!, app.t) : Math.min(j, app.t);
        const v = valsAt(C, k, N)[i];
        if (v == null) continue;
        const d = Math.abs(G.Y(v) - y);
        if (d < bd) { bd = d; best = i; }
      }
      api.pick({ i: bd < 28 ? best : -1, k: Math.max(1, Math.min(N, Math.ceil(Math.min(j, app.t)))) });
    });
    return r;
  };
}

/** Barres fluides : tempo constant, rang continu avec amorti, échelle à 15 % de marge. */
function BarsR(md: Model): RendererFactory {
  const { N, P, TEAM, CT, avatar, pad, pcalc } = md;
  return (viz, app, api) => {
    viz.innerHTML = `<div class="cr-hero"><div class="cr-art"></div><div class="cr-front"><span class="cr-tag"></span><b class="cr-name"></b><div class="cr-tot"><b class="cr-sc"></b><span class="cr-mt"></span><i class="cr-df"></i></div></div></div>
    <div class="cr-tracks">${TEAM.map((p, i) => `<button type="button" class="cr-row" data-i="${i}" aria-label="Fiche ${esc(p.g)}"><i class="cr-rk"></i>${avatar(i)}<span class="cr-lane"><span class="cr-ghost"></span><span class="cr-fill"></span><strong>${esc(p.g)}</strong>${pad(i)}</span><b class="cr-vl">0</b><span class="cr-pop"></span></button>`).join('')}</div>`;
    const q = (s: string) => viz.querySelector(s) as HTMLElement, tracks = q('.cr-tracks');
    const rows = ([...tracks.children] as HTMLElement[]).map((el) => ({
      el, rk: el.querySelector('.cr-rk')!, fill: el.querySelector('.cr-fill') as HTMLElement, ghost: el.querySelector('.cr-ghost') as HTMLElement,
      vl: el.querySelector('.cr-vl')!, pop: el.querySelector('.cr-pop') as HTMLElement,
    }));
    const H = { art: q('.cr-art'), tag: q('.cr-tag'), name: q('.cr-name'), sc: q('.cr-sc'), mt: q('.cr-mt'), df: q('.cr-df') };
    let RH = 40, y: number[] = [], tgt: number[] = [], order: number[] = [], dom = 4, lastK = 0, leader = -2, from: Data | null = null, mix0 = 0;
    const ro = new ResizeObserver(() => { RH = tracks.clientHeight / 6; app.settle = Math.max(app.settle, 2); });
    ro.observe(tracks);
    tracks.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('.cr-row') as HTMLElement | null; if (b) api.pick({ i: Number(b.dataset.i), k: Math.max(1, Math.round(app.t)) }); });
    const pop = (el: HTMLElement, txt: string) => {
      if (reduce()) return;
      el.textContent = txt;
      el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.25 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 950, easing: 'ease-out' });
    };
    const r: Renderer = {
      reset(keep) {
        if (keep !== true) { order = [...Array(P).keys()]; y = [...order]; tgt = [...order]; dom = 4; from = null; }
        lastK = Math.floor(app.t); leader = -2;
        set(H.mt, MET[app.m].replace('% ', '') + (app.bal && !RATIO(app.m) ? ' · équil.' : ''));
        app.settle = Math.max(app.settle, 4);
      },
      morph(prev) { from = prev; mix0 = performance.now(); r.reset(true); },
      jump() { lastK = Math.floor(app.t); },
      destroy() { ro.disconnect(); },
      focus() { rows[order[0]]?.el.focus(); },
      frame(dt, D) {
        const isR = RATIO(app.m);
        let e = 1;
        if (from) { e = sm(Math.min(1, (performance.now() - mix0) / 650)); if (e >= 1) from = null; else app.settle = Math.max(app.settle, 2); }
        const CC = from ? mixCum(from.cum, D.cum, e) : D.cum, vals = valsAt(CC, app.t, N), num = (v: number | null) => (v == null ? -1 : v), idx: number[] = [];
        order.forEach((i, k) => { idx[i] = k; });
        order = [...order].sort((a, b) => num(vals[b]) - num(vals[a]) || idx[a] - idx[b]);
        const a = reduce() ? 1 : 1 - Math.exp(-dt / 110);
        let moving = false;
        order.forEach((i, k) => { tgt[i] = k; y[i] += (k - y[i]) * a; if (Math.abs(k - y[i]) > 0.01) moving = true; });
        if (moving && !app.playing) app.settle = Math.max(app.settle, 2);
        const gv = app.bal && !isR ? valsAt(pcalc(app.m, false).cum, app.t, N) : null;
        let mx = Math.max(0, ...vals.map(num));
        if (gv) for (let i = 0; i < P; i++) if (CT[i].c && y[i] < 5.5) mx = Math.max(mx, gv[i]!);
        if (isR) dom = 100;
        else { dom += (Math.max(4, mx * 1.15) - dom) * (reduce() ? 1 : 1 - Math.exp(-dt / 320)); if (dom < mx) dom = mx; }
        const lab = vals.map((v) => (v == null ? null : Math.round(v))), k = Math.floor(app.t);
        if (!isR && app.playing && k !== lastK && k < N) D.cum[k + 1].forEach((x, i) => { const n = Math.round(x ?? 0) - Math.round(D.cum[k][i] ?? 0); if (n > 0 && y[i] < 5.5) pop(rows[i].pop, `+${n}`); });
        lastK = k;
        const valid = lab.filter((v): v is number => v != null), top = valid.length ? Math.max(...valid) : 0, tied = valid.filter((x) => x === top).length;
        const sorted = [...valid].sort((x, z) => z - x), li = order.find((i) => lab[i] === top) ?? 0;
        rows.forEach((rw, i) => {
          const yy = y[i];
          rw.el.style.transform = `translate3d(0,${(yy * RH).toFixed(1)}px,0)`;
          rw.el.style.zIndex = String((tgt[i] < yy - 0.02 ? 40 : 20) - Math.round(yy));
          rw.el.style.opacity = yy > 5.4 ? String(Math.max(0, 1 - (yy - 5.4) / 0.6)) : '1';
          rw.el.tabIndex = yy < 5.5 ? 0 : -1;
          rw.fill.style.transform = `translate3d(${((Math.max(0, num(vals[i])) / dom) * 100 - 100).toFixed(2)}%,0,0)`;
          const gi = gv && CT[i].c ? gv[i] : null;
          rw.ghost.style.opacity = gi != null ? String(from ? e : 1) : '0';
          if (gi != null) rw.ghost.style.transform = `translate3d(${((gi / dom) * 100 - 100).toFixed(2)}%,0,0)`;
          set(rw.vl, lab[i] == null ? '—' : `${lab[i]}${isR ? '%' : ''}`);
          set(rw.rk, lab[i] == null ? '—' : 1 + valid.filter((x) => x > lab[i]!).length);
          rw.el.classList.toggle('is-lead', top > 0 && lab[i] === top);
        });
        const cur = Math.max(1, Math.round(app.t)), recent = D.ev.some((ev) => ev.k <= cur && ev.k > cur - 6 && ev.i === li);
        set(H.tag, !top ? 'Départ' : tied > 1 ? `${tied} ex æquo` : recent ? 'Prend la tête' : 'En tête');
        set(H.name, !top ? (isR ? 'Dès 10 matchs' : 'Tous à zéro') : TEAM[li].g);
        set(H.sc, `${top}${isR ? ' %' : ''}`);
        set(H.df, tied === 1 && top && sorted.length > 1 ? `+${top - sorted[1]}${isR ? ' pts' : ''} sur le 2ᵉ` : '');
        const key = !top ? -1 : li;
        if (key !== leader) {
          leader = key; H.art.innerHTML = key < 0 ? '' : avatar(key);
          const el = H.art.firstElementChild;
          if (el && !reduce()) el.animate([{ transform: 'translateX(20%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
        }
      },
    };
    return r;
  };
}

/** Forme du club sur la saison : +1 par victoire, −1 par défaite, découpée en périodes. */
function SeasonR(md: Model): RendererFactory {
  const { N, PO, STREAKS, span } = md;
  return (viz, app, api) => {
    viz.innerHTML = `<div class="cr-lhead"><span class="cr-lt"></span><b class="cr-ln"></b><span class="cr-lv"></span></div>
    <div class="cr-plot"><svg class="cr-ls" aria-hidden="true"><g class="cr-cols"></g><g class="cr-grid"></g><g><path class="cr-fl" fill="none" stroke="#a9b8dc" stroke-width="2.4" stroke-linecap="round"/><path class="cr-up" fill="none" stroke="#9dff7a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path class="cr-dn" fill="none" stroke="#ff6b8a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g><g class="cr-ann"></g><circle class="cr-hd" r="5" fill="#fff"/></svg><div class="cr-toast" role="status"></div><span class="cr-hint cr-hint--top">Touche une période</span></div>`;
    const q = (s: string) => viz.querySelector(s) as HTMLElement;
    const plot = q('.cr-plot'), svg = q('.cr-ls'), cols = q('.cr-cols'), grid = q('.cr-grid'), ann = q('.cr-ann'), hd = q('.cr-hd'), toastEl = q('.cr-toast'), hint = q('.cr-hint');
    const P3 = { up: q('.cr-up'), dn: q('.cr-dn'), fl: q('.cr-fl') }, L = { ln: q('.cr-ln'), lv: q('.cr-lv'), lt: q('.cr-lt') };
    let W = 300, HH = 400, ymax = 4, ymin = -4, prevT = 0, GEO: { pl: number; pr: number } | null = null;
    const ro = new ResizeObserver(() => { W = plot.clientWidth; HH = plot.clientHeight; svg.setAttribute('viewBox', `0 0 ${W} ${HH}`); app.settle = Math.max(app.settle, 2); });
    ro.observe(plot);
    const r: Renderer = {
      reset() { prevT = app.t; app.settle = Math.max(app.settle, 4); },
      jump() { prevT = app.t; },
      destroy() { ro.disconnect(); },
      frame(dt, D) {
        const t = app.t, C = D.cum, k0 = Math.floor(t), v = valsAt(C, t, N)[0]!, ease = (x: number) => (reduce() ? 1 : 1 - Math.exp(-dt / x)), Gs = D.G!;
        let mx = v, mn = v;
        for (let k = 0; k <= k0; k++) { const c = C[k][0]!; if (c > mx) mx = c; if (c < mn) mn = c; }
        const tx = Math.max(4, mx + 3), tn = Math.min(-4, mn - 3);
        ymax += (tx - ymax) * ease(320); ymin += (tn - ymin) * ease(320);
        if (ymax < mx + 1) ymax = mx + 1;
        if (ymin > mn - 1) ymin = mn - 1;
        if (!app.playing && (Math.abs(tx - ymax) > 0.05 || Math.abs(tn - ymin) > 0.05)) app.settle = Math.max(app.settle, 2);
        const pl = 34, pr = 12, pt = PO ? 30 : 20, pb = 40, X = (k: number) => pl + (k / Math.max(1, N)) * (W - pl - pr), Y = (s: number) => pt + (1 - (s - ymin) / (ymax - ymin)) * (HH - pt - pb);
        GEO = { pl, pr };
        let c = '';
        Gs.forEach((g, j) => {
          const x1 = X(g.a - 1), x2 = X(g.b), w = x2 - x1;
          if (j % 2) c += `<rect x="${x1.toFixed(1)}" y="${pt - 12}" width="${w.toFixed(1)}" height="${HH - pt - pb + 30}" fill="#ffffff07"/>`;
          c += `<line x1="${x1.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${pt - 12}" y2="${HH - pb + 18}" stroke="#98c5ef22"/>`;
          if (w > 22) c += `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${pt - 2}" text-anchor="middle">${esc(g.short)}</text>`;
          if (g.a - 1 < t && w > 16) {
            const e = Math.min(g.b, Math.max(g.a, Math.round(t)));
            let s = 0; for (let k = g.a; k <= e; k++) s += STEP(md.MATCHES[k - 1].r);
            c += `<text class="cr-res" x="${((x1 + x2) / 2).toFixed(1)}" y="${HH - pb + 16}" text-anchor="middle" fill="${s > 0 ? '#9dff7a' : s < 0 ? '#ff6b8a' : '#a9b8dc'}">${sign(s)}</text>`;
          }
        });
        if (PO && PO.a - 1 < t) {
          const x1 = X(PO.a - 1), x2 = X(Math.min(PO.b, t));
          c += `<path d="M${x1.toFixed(1)} ${pt + 8}V${pt + 2}H${x2.toFixed(1)}V${pt + 8}" fill="none" stroke="#ffd24a" stroke-width="1.5"/>${x2 - x1 > 48 ? `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${pt + 16}" text-anchor="middle" fill="#ffd24a">PLAYOFFS</text>` : ''}`;
        }
        cols.innerHTML = c;
        const st = nice((ymax - ymin) / 4);
        let g = '';
        for (let s = Math.ceil(ymin / st) * st; s <= ymax + 1e-9; s += st) {
          const y = Y(s).toFixed(1);
          g += `<line${s === 0 ? ' class="cr-zero"' : ''} x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end">${sign(s)}</text>`;
        }
        if (N) g += `<text class="cr-xl" x="${pl}" y="${HH - 6}">${day(md.MATCHES[0].date)}</text><text class="cr-xl" x="${W - pr}" y="${HH - 6}" text-anchor="end">${day(md.MATCHES[N - 1].date)}</text>`;
        grid.innerHTML = g;
        // Un trait vert qui monte, rouge qui descend, gris à plat.
        const d: Record<'up' | 'dn' | 'fl', string> = { up: '', dn: '', fl: '' };
        let prev: string | null = null;
        const segm = (k1: number, k2: number, v1: number, v2: number) => {
          const dir = v2 > v1 ? 'up' : v2 < v1 ? 'dn' : 'fl', p1 = `${X(k1).toFixed(1)} ${Y(v1).toFixed(1)}`, p2 = `${X(k2).toFixed(1)} ${Y(v2).toFixed(1)}`;
          d[dir] += (prev === dir + p1 ? '' : `M${p1}`) + `L${p2}`;
          prev = dir + p2;
        };
        for (let k = 1; k <= k0 && k <= N; k++) segm(k - 1, k, C[k - 1][0]!, C[k][0]!);
        if (t < N && t > k0) segm(k0, t, C[k0][0]!, v);
        (Object.keys(P3) as (keyof typeof P3)[]).forEach((key) => P3[key].setAttribute('d', d[key]));
        hd.setAttribute('cx', X(t).toFixed(1)); hd.setAttribute('cy', Y(v).toFixed(1));
        let an = '';
        for (const z of STREAKS) {
          if (z.a > t) continue;
          const e = Math.min(z.b, k0), len = e - z.a + 1;
          if (len < (z.r === 'w' ? 5 : 4)) continue;
          const vs: number[] = [];
          for (let k = z.a - 1; k <= e; k++) vs.push(C[k][0]!);
          const yy = z.r === 'w' ? Y(Math.max(...vs)) - 8 : Y(Math.min(...vs)) + 17;
          an += `<text x="${X((z.a - 1 + e) / 2).toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" fill="${z.r === 'w' ? '#9dff7a' : '#ff6b8a'}">${len} ${z.r === 'w' ? 'V' : 'D'}</text>`;
        }
        ann.innerHTML = an;
        if (t < 1 || !Gs.length) { set(L.lt, 'Départ'); set(L.ln, '0'); set(L.lv, 'victoires − défaites'); }
        else {
          const kc = Math.max(1, Math.min(N, Math.ceil(t))), gg = Gs.find((x) => x.a <= kc && kc <= x.b) ?? Gs[Gs.length - 1];
          const s = span(gg.a, Math.min(gg.b, Math.max(gg.a, Math.round(t))));
          set(L.lt, gg.label); set(L.ln, `${sign(s.w - s.l)} · ${s.w} V ${s.l} D`); set(L.lv, `saison ${sign(Math.round(v))}`);
        }
        const ev = D.ev.find((x) => x.k > prevT && x.k <= t);
        if (ev && app.playing && !reduce()) toast(toastEl, ev.text);
        prevT = t;
        hint.style.opacity = app.playing || t < 1 ? '0' : '1';
      },
    };
    plot.addEventListener('click', (e) => {
      if (!GEO || app.t < 1) return;
      const b = plot.getBoundingClientRect(), k = ((e.clientX - b.left - GEO.pl) / (W - GEO.pl - GEO.pr)) * N;
      if (k < 0 || k > app.t + 0.5) return;
      api.pick({ i: -1, k: Math.max(1, Math.min(N, Math.ceil(k))) });
    });
    return r;
  };
}

const tile = (b: unknown, label: string, small = '') => `<div><b>${b}</b><span>${label}</span>${small ? `<small>${small}</small>` : ''}</div>`;
const per = (n: number, d: number, f = dec) => (d ? f(n / d) : '—');
const ratio = (n: number, d: number) => (d ? pct(n / d) : '—');

/** La course des joueurs. */
export function mountPlayers(root: HTMLElement, data: CourseData, opts: CourseOptions = {}): CourseHandle {
  const md = buildModel(data);
  const { MATCHES, N, TEAM, COL, avatar, K, BYC, MOST, STRIP, pad, PF, pcalc } = md;
  const pstats = (i: number, upto: number, m: string) => {
    const z0 = () => ({ m: 0, g: 0, a: 0, w: 0, pa: 0, pm: 0, sh: 0 });
    const s = { m: 0, g: 0, a: 0, w: 0, d: 0, l: 0, bs: 0, hit: 0, bg: 0, ba: 0, best: null as { v: number; x: M } | null, C: z0(), S: z0() };
    let run = 0;
    for (let k = 0; k < upto; k++) {
      const x = MATCHES[k], p = x.lines.find((l) => l[0] === i);
      if (!p) continue;
      const [, g, a, pa, pm, sh] = p, isC = x.ctrl === i, z = isC ? s.C : s.S;
      s.m++; s.g += g; s.a += a; s[x.r]++; run = x.r === 'w' ? run + 1 : 0; s.bs = Math.max(s.bs, run);
      z.m++; z.g += g; z.a += a; z.w += x.r === 'w' ? 1 : 0; z.pa += pa; z.pm += pm; z.sh += sh;
      const v = m === 'assists' ? a : m === 'combined' ? g + a : g;
      if (v > 0) s.hit++;
      if (!s.best || v > s.best.v) s.best = { v, x };
      s.bg += g * (isC ? K[i].g : 1); s.ba += a * (isC ? K[i].a : 1);
    }
    return s;
  };
  const sheet = (hit: Hit, app: AppState) => {
    if (hit.i < 0 || !N) return '';
    const i = hit.i, upto = Math.max(1, Math.round(app.t)), m = app.m, s = pstats(i, upto, m), R = RATIO(m), bal = app.bal && !R;
    const go = TEAM[i].memberId ? `<button type="button" class="cr-x cr-go" data-goto="${TEAM[i].memberId}">Voir la fiche de ${esc(TEAM[i].g)}</button>` : '';
    const head = `<header class="cr-sh" style="--c:${COL[i]}">${avatar(i)}<div><b>${esc(TEAM[i].g)}</b><small>${MET[m]} · au ${day(MATCHES[upto - 1].date)} · ${s.m} match${s.m > 1 ? 's' : ''}</small></div><button type="button" class="cr-x">Fermer</button></header>`;
    if (!s.m) return `${head}<p>Pas encore joué à ce stade de la saison.</p>${go}`;
    const c = s.C, o = s.S;
    const ctrl = c.m ? `<div class="cr-cl${i === MOST ? ' is-most' : ''}">${pad(i)}<span>Aux commandes dans <b>${c.m}</b> de ses ${s.m} matchs (${pct(c.m / s.m)})${i === MOST ? ' · <b>le plus souvent du club</b>' : ''}. Il y joue aussi les bots : ${per(c.pa, c.m, dec1)} passes tentées par match, contre ${per(o.pa, o.m, dec1)} sans.</span></div>` : '';
    const best = s.best && s.best.v > 0 ? tile(s.best.v, 'Record en un match', `${esc(s.best.x.opp)} · ${day(s.best.x.date)}`) : tile('—', 'Record en un match');
    type Z = typeof c;
    const T = (rows: [string, (z: Z) => string | number][], tot: [string, string] | null) =>
      `<table class="cr-ef"><tr><th></th>${c.m ? '<th>Aux cmd.</th>' : ''}<th>${c.m ? 'Sans' : 'Par match'}</th></tr>${rows.map(([l, f]) => `<tr><td>${l}</td>${c.m ? `<td>${f(c)}</td>` : ''}<td>${f(o)}</td></tr>`).join('')}${tot ? `<tr class="is-tot"><td>${tot[0]}</td><td colspan="${c.m ? 2 : 1}">${tot[1]}</td></tr>` : ''}</table>`;
    const rowM: [string, (z: Z) => number] = ['Matchs', (z) => z.m];
    let tiles = '', eff = '';
    if (m === 'goals') {
      const Gv = bal ? Math.round(s.bg) : s.g;
      tiles = tile(Gv, bal ? 'Buts équilibrés' : 'Buts', bal && c.m ? `EA : ${s.g}` : '') + tile(per(Gv, s.m), 'Buts par match') + best + tile(pct(s.hit / s.m), 'Matchs avec un but');
      eff = T([rowM, ['Buts / match', (z) => per(z.g, z.m)], ['Tirs / match', (z) => per(z.sh, z.m, dec1)], ['Buts par tir', (z) => ratio(z.g, z.sh)]], c.m ? ['Total EA → équilibré', `${s.g} → ${Math.round(s.bg)}`] : null);
    } else if (m === 'assists') {
      const A = bal ? Math.round(s.ba) : s.a;
      tiles = tile(A, bal ? 'Passes D. équilibrées' : 'Passes D.', bal && c.m ? `EA : ${s.a}` : '') + tile(per(A, s.m), 'Passes D. par match') + tile(ratio(c.pm + o.pm, c.pa + o.pa), 'Passes réussies') + best;
      eff = T([rowM, ['Passes D. / match', (z) => per(z.a, z.m)], ['Passes tentées / match', (z) => per(z.pa, z.m, dec1)], ['% passes réussies', (z) => ratio(z.pm, z.pa)]], c.m ? ['Total EA → équilibré', `${s.a} → ${Math.round(s.ba)}`] : null);
    } else if (m === 'combined') {
      const Tt = bal ? Math.round(s.bg + s.ba) : s.g + s.a;
      tiles = tile(Tt, bal ? 'Buts + PD équil.' : 'Buts + PD', bal && c.m ? `EA : ${s.g + s.a}` : '') + tile(per(Tt, s.m), 'Par match') + tile(bal ? `${Math.round(s.bg)} · ${Math.round(s.ba)}` : `${s.g} · ${s.a}`, 'Buts · Passes D.') + best;
      eff = T([rowM, ['Buts + PD / match', (z) => per(z.g + z.a, z.m)], ['Passes tentées / match', (z) => per(z.pa, z.m, dec1)], ['Buts par tir', (z) => ratio(z.g, z.sh)]], c.m ? ['Total EA → équilibré', `${s.g + s.a} → ${Math.round(s.bg + s.ba)}`] : null);
    } else {
      tiles = tile(pct(s.w / s.m), '% de victoires', s.m < MINM ? 'courbe dès 10 matchs' : '') + tile(`${s.w}-${s.d}-${s.l}`, 'V-N-D') + tile(s.w, 'Victoires') + tile(s.bs, 'Meilleure série', 'victoires de suite sur ses matchs');
      eff = T([rowM, ['% de victoires', (z) => ratio(z.w, z.m)]], null);
    }
    const note = c.m
      ? (R ? '<p>Pas de correction : une victoire est le résultat de l’équipe.</p>' : '<p>Les totaux gonflent aux commandes, les ratios (réussite, buts par tir) restent comparables.</p>')
      : '<p>N’a jamais contrôlé l’équipe : ses chiffres EA sont déjà comparables.</p>';
    return `${head}${ctrl}<div class="cr-sg">${tiles}</div><div>${c.m ? '<h4>Aux commandes / sans</h4>' : ''}${eff}${note}</div>${go}`;
  };
  const strip = STRIP.length ? `<div class="cr-why">${STRIP.map((i) => `<button type="button" class="cr-wy${i === MOST ? ' is-most' : ''}" data-pick="${i}" aria-label="Fiche ${esc(TEAM[i].g)}"><i class="cr-pad${i === MOST ? ' is-most' : ''}">${PAD}</i><b>${esc(TEAM[i].g)}</b><span class="cr-wc"></span><span class="cr-wv"></span></button>`).join('')}</div>` : '';
  return App(root, md, {
    title: 'La course', views: [['lines', 'Courbes'], ['bars', 'Barres']], chips: Object.entries(MET),
    opts: `<div class="cr-opts">${seg('bal', [['0', 'Stats EA'], ['1', 'Équilibrées']], '0', 'Statistiques')}${BYC.length ? `<span class="cr-legend"><i class="cr-pad is-most">${PAD}</i>aux commandes</span>` : ''}</div>${strip}`,
    data: (app) => pcalc(app.m, app.bal && !RATIO(app.m)),
    renderer: (app) => (app.view === 'bars' ? BarsR(md) : LinesR(md, {
      topN: 6, marks: true, hint: 'Touche une courbe ou une photo',
      ratio: (a) => RATIO(a.m),
      series: () => TEAM.map((p, i) => ({ label: p.g, color: COL[i], av: avatar(i), badge: pad(i) })),
      ghost: (a) => (a.bal && !RATIO(a.m) ? { cum: pcalc(a.m, false).cum, ids: BYC } : null),
      header: (vals, order, a) => {
        const R = RATIO(a.m), lab = vals.map((v) => (v == null ? -1 : Math.round(v))), top = Math.max(-1, ...lab), ties = lab.filter((x) => x === top).length, li = order.find((i) => lab[i] === top) ?? 0;
        if (top <= 0) return { tag: 'Départ', name: R ? 'Dès 10 matchs joués' : 'Tous à zéro', val: '' };
        return { tag: ties > 1 ? `${ties} ex æquo` : 'En tête', name: TEAM[li].g, val: R ? `${top} % de victoires` : `${top} ${MET[a.m]}${a.bal ? ' équil.' : ''}` };
      },
    })),
    sheet,
    onGoto: opts.onOpenPlayer,
    after: (app, root) => {
      if (!STRIP.length) return;
      const k = Math.max(0, Math.min(N, Math.round(app.t))), R = RATIO(app.m);
      root.querySelectorAll<HTMLElement>('.cr-wy').forEach((el) => {
        const i = Number(el.dataset.pick), f = PF[i], c = f.c[k];
        set(el.querySelector('.cr-wc')!, c ? `${c} m. aux cmd.` : 'pas encore aux cmd.');
        let h = '';
        if (c && R) { const s = f.s[k]; h = `${pct(f.cw[k] / c)} aux cmd.${s ? ` · ${pct(f.sw[k] / s)} sans` : ''}`; }
        else if (c) {
          const ea = Math.round(pcalc(app.m, false).cum[k][i] ?? 0), bl = Math.round(pcalc(app.m, true).cum[k][i] ?? 0);
          h = app.bal ? `<s>${ea}</s> → <em>${bl}</em> ${UNIT[app.m]}` : `${ea} ${UNIT[app.m]} <em>dont ~${ea - bl} via les bots</em>`;
        }
        html(el.querySelector('.cr-wv')!, h);
      });
    },
  });
}

/** La forme du club. */
export function mountClub(root: HTMLElement, data: CourseData): CourseHandle {
  const md = buildModel(data);
  const { MATCHES, P, TEAM, pad, groups, cdata, span } = md;
  const sheet = (hit: Hit, app: AppState) => {
    const G = groups(app.grp), j = app.m === 'compare' && hit.i >= 0 ? hit.i : G.findIndex((g) => g.a <= hit.k && hit.k <= g.b);
    if (j < 0) return '';
    const g = G[j];
    if (app.t < g.a - 0.5) return '';
    const e = Math.max(g.a, Math.min(g.b, Math.round(app.t))), s = span(g.a, e), sol = s.w - s.l, c = sol > 0 ? '#9dff7a' : sol < 0 ? '#ff6b8a' : '#a9b8dc';
    const top = [...s.sc.keys()].sort((a, b) => s.sc[b] - s.sc[a])[0];
    const ct = [...s.ct.keys()].filter((i) => s.ct[i]).sort((a, b) => s.ct[b] - s.ct[a]).map((i) => (i === P ? `personne ${s.ct[i]}` : `${esc(TEAM[i].g)} ${s.ct[i]}`)).join(' · ');
    const list = `<ul class="cr-ml">${Array.from({ length: s.b - s.a + 1 }, (_, jj) => { const x = MATCHES[s.a - 1 + jj]; return `<li><i class="is-${x.r}">${x.r === 'w' ? 'V' : x.r === 'd' ? 'N' : 'D'}</i><b>${x.gf} – ${x.ga}</b><span>${esc(x.opp)}</span>${x.ctrl >= 0 ? pad(x.ctrl) : ''}</li>`; }).join('')}</ul>`;
    return `<header class="cr-sh" style="--c:${c}"><span class="cr-av cr-ini" style="background:${c};color:#061532">${sign(sol)}</span><div><b>${esc(g.label)}</b><small>${day(MATCHES[g.a - 1].date)} → ${day(MATCHES[e - 1].date)} · ${s.n} match${s.n > 1 ? 's' : ''}${e < g.b ? ' · en cours' : ''}</small></div><button type="button" class="cr-x">Fermer</button></header>
    <div class="cr-sg">${tile(`${s.w}-${s.d}-${s.l}`, 'V-N-D') + tile(sign(sol), 'Solde V − D') + tile(pct(s.w / s.n), '% de victoires') + tile(s.bs, 'Meilleure série', 'victoires de suite') + tile(`${s.gf} – ${s.ga}`, 'Buts pour – contre') + tile(s.sc[top] ? esc(TEAM[top].g) : '—', 'Meilleur buteur', s.sc[top] ? `${s.sc[top]} but${s.sc[top] > 1 ? 's' : ''} (EA)` : '')}</div>
    ${ct ? `<div class="cr-cl"><i class="cr-pad">${PAD}</i><span>Aux commandes : ${ct}</span></div>` : ''}${list}`;
  };
  return App(root, md, {
    title: 'La forme', chips: [['saison', 'Saison'], ['compare', 'Comparer']], remountOnChip: true, grp: 'week',
    opts: `<div class="cr-opts">${seg('grp', [['week', 'Semaine'], ['2w', 'Quinzaine'], ['month', 'Mois']], 'week', 'Découpage')}<span class="cr-legend"><i class="cr-dash" style="background:#9dff7a"></i>V <i class="cr-dash" style="background:#ff6b8a"></i>D</span></div>`,
    data: cdata,
    renderer: (app) => (app.m === 'saison' ? SeasonR(md) : LinesR(md, {
      topN: 12, local: true, hint: 'Touche une courbe ou une période', signed: () => true,
      xmax: (D) => Math.max(1, ...D.G!.map((g) => g.b - g.a + 1)),
      series: (a) => groups(a.grp).map((g, j) => ({ label: g.short, a: g.a, b: g.b, color: GCOL[j % GCOL.length], av: `<span class="cr-av cr-ini" style="background:${GCOL[j % GCOL.length]};color:#061532">${j + 1}</span>` })),
      width: (i, _order, shown) => (i === Math.max(-1, ...shown) ? 3.4 : 2),
      header: (vals, _order, _a, D) => {
        const startedIdx = D.G!.map((_g, j) => j).filter((j) => vals[j] != null);
        if (!startedIdx.length) return { tag: 'Départ', name: '', val: '' };
        const cur = startedIdx[startedIdx.length - 1], best = startedIdx.reduce((b, j) => (vals[j]! > vals[b]! ? j : b), startedIdx[0]);
        return { tag: 'En cours', name: `${D.G![cur].label} · ${sign(Math.round(vals[cur]!))}`, val: startedIdx.length > 1 ? `meilleure ${sign(Math.round(vals[best]!))}` : '' };
      },
    })),
    sheet,
  });
}
