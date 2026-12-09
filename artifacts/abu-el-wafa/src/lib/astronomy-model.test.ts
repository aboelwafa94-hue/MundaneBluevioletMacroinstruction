import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASTRONOMY_SOURCES,
  ECLIPSE_FACTS,
  moonIllumination,
  moonPhaseName,
  orbitRadius,
  PLANETS,
  planetDisplayDiameter,
  planetPosition,
  seasonForOrbitAngle,
  SEASONAL_FACT,
} from './astronomy-model';

test('the solar-system model lists the eight planets in correct order with NASA facts', () => {
  assert.deepEqual(PLANETS.map((planet) => planet.id), [
    'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
  ]);
  assert.equal(PLANETS[2].diameterKm, 12756);
  assert.equal(PLANETS[4].diameterKm, 142984);
  assert.ok(PLANETS.every((planet) => planet.distanceAu > 0 && planet.orbitalPeriodDays > 0));
  assert.ok(ASTRONOMY_SOURCES.some((source) => source.url.includes('nssdc.gsfc.nasa.gov')));
});

test('relative-scale orbital distances preserve planet order and simplified spacing is explicitly distinct', () => {
  const relative = PLANETS.map((planet) => orbitRadius(planet, 'relative'));
  const simplified = PLANETS.map((planet) => orbitRadius(planet, 'simplified'));
  assert.ok(relative.every((radius, index) => index === 0 || radius > relative[index - 1]));
  assert.ok(simplified.every((radius, index) => index === 0 || radius > simplified[index - 1]));
  assert.notEqual(relative[7] / relative[0], simplified[7] / simplified[0]);
  assert.equal(orbitRadius(PLANETS[7], 'relative', 1, 13, 0.5), relative[7] / 2);
  assert.equal(planetDisplayDiameter(PLANETS[2], 'relative', 3), 3);
});

test('planet animation uses each verified orbital period and remains periodic', () => {
  for (const planet of PLANETS) {
    const start = planetPosition(planet, 0, 300, 220, 'relative');
    const afterOrbit = planetPosition(planet, planet.orbitalPeriodDays, 300, 220, 'relative');
    assert.ok(Math.abs(start.x - afterOrbit.x) < 1e-8, `${planet.id} x position should repeat`);
    assert.ok(Math.abs(start.y - afterOrbit.y) < 1e-8, `${planet.id} y position should repeat`);
  }
});

test('Moon illumination and phase names match the primary phases', () => {
  assert.equal(moonIllumination(0), 0);
  assert.ok(Math.abs(moonIllumination(90) - 0.5) < 1e-12);
  assert.equal(moonIllumination(180), 1);
  assert.ok(Math.abs(moonIllumination(270) - 0.5) < 1e-12);
  assert.equal(moonPhaseName(0, 'ar'), 'المحاق');
  assert.equal(moonPhaseName(90, 'en'), 'First Quarter');
  assert.equal(moonPhaseName(180, 'ar'), 'البدر');
  assert.equal(moonPhaseName(270, 'en'), 'Last Quarter');
});

test('Earth season mapping follows its axial tilt convention in both hemispheres', () => {
  assert.equal(seasonForOrbitAngle(0, 'north', 'ar'), 'الربيع');
  assert.equal(seasonForOrbitAngle(89, 'north', 'en'), 'Spring');
  assert.equal(seasonForOrbitAngle(90, 'north', 'en'), 'Summer');
  assert.equal(seasonForOrbitAngle(179, 'north', 'en'), 'Summer');
  assert.equal(seasonForOrbitAngle(180, 'north', 'en'), 'Autumn');
  assert.equal(seasonForOrbitAngle(90, 'south', 'en'), 'Winter');
  assert.equal(seasonForOrbitAngle(269, 'south', 'en'), 'Spring');
  assert.equal(seasonForOrbitAngle(270, 'south', 'ar'), 'الصيف');
  assert.match(SEASONAL_FACT.ar, /ليس من تغيّر بعدها/);
});

test('eclipse models use the correct alignment and explain why eclipses are not monthly', () => {
  assert.match(ECLIPSE_FACTS.solar.alignment.ar, /القمر/);
  assert.match(ECLIPSE_FACTS.lunar.alignment.ar, /الأرض/);
  assert.match(ECLIPSE_FACTS.solar.explanation.ar, /مائل/);
});
