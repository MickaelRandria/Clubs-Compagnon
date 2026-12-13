import assert from 'node:assert/strict';
import test from 'node:test';
import { teamController } from '../shared/course.js';

const sheet = (...pa: number[]) => pa.map((passAttempts) => ({ passAttempts }));

test('celui qui contrôle toute l’équipe tente bien plus de passes que les autres', () => {
  assert.equal(teamController(sheet(14, 82, 12), 5600), 1);
});

test('personne aux commandes quand les passes sont proches', () => {
  assert.equal(teamController(sheet(40, 35, 30), 5600), -1);
});

test('il faut au moins 40 passes tentées', () => {
  assert.equal(teamController(sheet(39, 5, 4), 5600), -1);
});

test('un match abandonné est ramené à un match complet', () => {
  // 30 passes en un quart de match : 120 sur un match complet.
  assert.equal(teamController(sheet(30, 6), 1375), 0);
  assert.equal(teamController(sheet(30, 6), null), -1);
});

test('un joueur seul aux commandes suffit', () => {
  assert.equal(teamController(sheet(60), 5600), 0);
});
