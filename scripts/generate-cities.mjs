#!/usr/bin/env node
/**
 * Builds data/cities.json from the GeoNames cities15000 dataset.
 *
 * Usage:
 *   1. Download https://download.geonames.org/export/dump/cities15000.zip
 *   2. Extract cities15000.txt
 *   3. node scripts/generate-cities.mjs --input /path/to/cities15000.txt
 *
 * GeoNames data is licensed CC BY 4.0: https://www.geonames.org/
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const inputFlag = process.argv.indexOf('--input');
const input =
  inputFlag !== -1
    ? process.argv[inputFlag + 1]
    : resolve(process.env.TEMP ?? '/tmp', 'geonames', 'cities15000.txt');

const raw = await readFile(input, 'utf8');
const byCountry = new Map();

for (const line of raw.split('\n')) {
  if (!line) continue;
  const cols = line.split('\t');
  if (cols.length < 15) continue;

  const name = cols[1]?.trim();
  const lat = Number(cols[4]);
  const lng = Number(cols[5]);
  const featureClass = cols[6];
  const countryCode = cols[8]?.trim().toUpperCase();
  const population = Number(cols[14]) || 0;

  if (!name || featureClass !== 'P' || !countryCode || countryCode.length !== 2) continue;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  if (lat < -85 || lat > 85 || lng < -180 || lng > 180) continue;

  const list = byCountry.get(countryCode) ?? [];
  list.push({
    name,
    countryCode,
    lat: Math.round(lat * 1e5) / 1e5,
    lng: Math.round(lng * 1e5) / 1e5,
    population,
  });
  byCountry.set(countryCode, list);
}

const cities = [];
for (const [countryCode, list] of byCountry) {
  list.sort((a, b) => b.population - a.population);
  // Three cities per country keeps the pool globally balanced without
  // exploding the bundle size. Large countries naturally have larger cities.
  for (const city of list.slice(0, 3)) {
    cities.push(city);
  }
}

cities.sort((a, b) => a.countryCode.localeCompare(b.countryCode) || b.population - a.population);

const out = resolve(root, 'data', 'cities.json');
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(cities), 'utf8');

console.log(`Wrote ${cities.length} cities across ${byCountry.size} countries to ${out}`);
