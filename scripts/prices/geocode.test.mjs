import assert from 'node:assert/strict';
import test from 'node:test';
import { km, streetOf } from './geocode.mjs';

test('streetOf finds the street in the ways chains write shop names', () => {
  const cases = {
    'Ф01 - УЛ. ОБОРИЩЕ №72': 'ОБОРИЩЕ 72',
    '106 - София/ул. Хан Кубрат 67': 'Хан Кубрат 67',
    'Кауфланд Разград -  rp.Разград,бул. Априлско въстание 3A': 'Априлско въстание 3A',
    '0295 - Мосю Бриколаж - Пловдив - бул. 6 септември 223А': '6 септември 223А',
    'Минимарт, 1102 гр. София, район Студенстки, ж. к. Младост 1, бл. 109Б, вх.1': 'Младост 1',
    'Билла 197 СОФИЯ Ж.К. ОБЕЛЯ УЛ. ДИКО ИЛИЕВ 6': 'ДИКО ИЛИЕВ 6',
    'обект: 27 СТРЕЛБИЩЕ адрес: гр. София Ул. “Нишава” 167-171': 'Нишава 167-171',
    'обект: МУСАГЕНИЦА адрес: гр. София жк. Мусагеница бл.110': 'Мусагеница',
    '208 Inmedio Compact  гр. Варна, БУЛ.СЛИВНИЦА 185, ет.2': 'СЛИВНИЦА 185',
    'Б 2006 ЕООД КАРЛОВО 1': null,
    'DBG0023-RETAIL PARK SHUMEN': null,
  };
  for (const [name, street] of Object.entries(cases)) assert.equal(streetOf(name), street, name);
});

test('km measures distances on the map', () => {
  assert.ok(Math.abs(km({ lat: 42.6977, lng: 23.3217 }, { lat: 42.1354, lng: 24.7453 }) - 132) < 2); // Sofia - Plovdiv
});
