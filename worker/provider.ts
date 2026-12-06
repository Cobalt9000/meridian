import citiesData from '../data/cities.json';
import poolData from '../data/pool.json';
import {
  DISCOVERY_BBOX_HALF_SIZE,
  MAPILLARY_API,
  MAPILLARY_IMAGE_FIELDS,
  MAX_DISCOVERY_ATTEMPTS,
} from '../shared/constants';
import { pickFromPool } from '../shared/game';
import type { Location } from '../shared/types';
import type { Env } from './env';

interface City {
  name: string;
  countryCode: string;
  lat: number;
  lng: number;
  population: number;
}

interface MapillaryImage {
  id?: string;
  geometry?: { coordinates?: [number, number] };
  computed_geometry?: { coordinates?: [number, number] };
  sequence?: string;
  is_pano?: boolean;
}

interface MapillaryErrorBody {
  error?: { message?: string; code?: number };
}

export class NoImageryError extends Error {
  readonly code = 'NO_IMAGERY' as const;
  constructor(message = 'No Mapillary imagery was found for this round. Try again.') {
    super(message);
    this.name = 'NoImageryError';
  }
}

export class InvalidTokenError extends Error {
  readonly code = 'INVALID_TOKEN' as const;
  constructor(message = 'Mapillary rejected the token. Check it and try again.') {
    super(message);
    this.name = 'InvalidTokenError';
  }
}

export interface LocationProvider {
  pick(excludeImageIds: readonly string[], lastCountryCode: string | null): Promise<Location>;
}

const CITY_LIST = citiesData as City[];
const STATIC_POOL = poolData as Location[];

function weightedSample<T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  count: number,
  random: () => number,
): T[] {
  const pool = [...items];
  const result: T[] = [];
  while (result.length < count && pool.length > 0) {
    const weights = pool.map((item) => Math.max(1, weightOf(item)));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let target = random() * total;
    let index = 0;
    for (; index < pool.length; index += 1) {
      target -= weights[index] ?? 0;
      if (target <= 0) break;
    }
    if (index >= pool.length) index = pool.length - 1;
    const [picked] = pool.splice(index, 1);
    if (picked !== undefined) result.push(picked);
  }
  return result;
}

function bboxFor(city: City): string {
  const minLng = Math.max(-180, city.lng - DISCOVERY_BBOX_HALF_SIZE);
  const maxLng = Math.min(180, city.lng + DISCOVERY_BBOX_HALF_SIZE);
  const minLat = Math.max(-85, city.lat - DISCOVERY_BBOX_HALF_SIZE);
  const maxLat = Math.min(85, city.lat + DISCOVERY_BBOX_HALF_SIZE);
  return [minLng, minLat, maxLng, maxLat].map((value) => value.toFixed(6)).join(',');
}

function isInvalidTokenResponse(status: number, body: MapillaryErrorBody | null): boolean {
  if (status === 401 || status === 403) return true;
  const message = body?.error?.message?.toLowerCase() ?? '';
  return body?.error?.code === 190 || message.includes('oauth') || message.includes('access token');
}

class MapillaryProvider implements LocationProvider {
  private readonly failedCities = new Map<string, number>();

  constructor(private readonly token: string) {}

  async pick(
    excludeImageIds: readonly string[],
    lastCountryCode: string | null,
  ): Promise<Location> {
    if (!this.token.trim()) {
      throw new InvalidTokenError('A Mapillary client token is required to load locations.');
    }

    if (STATIC_POOL.length > 0) {
      const unused = STATIC_POOL.filter((entry) => !excludeImageIds.includes(entry.id));
      if (unused.length > 0) {
        const fromPool = pickFromPool(STATIC_POOL, excludeImageIds, lastCountryCode, Math.random);
        if (fromPool) return fromPool;
      }
    }

    const random = Math.random;
    const preferred = CITY_LIST.filter((city) => city.countryCode !== lastCountryCode);
    const fallback = CITY_LIST.filter((city) => city.countryCode === lastCountryCode);
    const candidates = [
      ...weightedSample(preferred, (city) => Math.sqrt(city.population + 1), MAX_DISCOVERY_ATTEMPTS - 2, random),
      ...weightedSample(fallback, (city) => Math.sqrt(city.population + 1), 2, random),
    ];
    const now = Date.now();
    const excluded = new Set(excludeImageIds);
    const usableFor = (city: City, images: MapillaryImage[]) => {
      const usable = images.filter((image) => {
        const id = typeof image.id === 'string' ? image.id : null;
        const coordinates = image.geometry?.coordinates ?? image.computed_geometry?.coordinates;
        return (
          id !== null &&
          !excluded.has(id) &&
          image.is_pano !== false &&
          Array.isArray(coordinates) &&
          Number.isFinite(coordinates[0]) &&
          Number.isFinite(coordinates[1])
        );
      });
      const withSequence = usable.filter(
        (image) => typeof image.sequence === 'string' && image.sequence.length > 0,
      );
      return {
        city,
        images: withSequence.length > 0 ? withSequence : usable,
      };
    };

    // Checking a few cities in parallel keeps round starts snappy while still
    // spreading requests across the free API budget.
    for (let offset = 0; offset < candidates.length; offset += 3) {
      const batch = candidates.slice(offset, offset + 3).filter((city) => {
        const cityKey = `${city.countryCode}:${city.name}`;
        return (this.failedCities.get(cityKey) ?? 0) <= now;
      });
      if (batch.length === 0) continue;

      const fetched = await Promise.all(
        batch.map(async (city) => {
          const images = await this.fetchCityImages(city);
          if (!images) {
            this.failedCities.set(`${city.countryCode}:${city.name}`, now + 10 * 60 * 1000);
            return null;
          }
          const usable = usableFor(city, images);
          if (usable.images.length === 0) {
            this.failedCities.set(`${city.countryCode}:${city.name}`, now + 10 * 60 * 1000);
            return null;
          }
          return usable;
        }),
      );

      const available = fetched.filter(
        (entry): entry is { city: City; images: MapillaryImage[] } => entry !== null,
      );
      if (available.length === 0) continue;

      const choices = available.flatMap((entry) =>
        entry.images.map((image) => ({ image, city: entry.city })),
      );
      const choice = choices[Math.floor(random() * choices.length)];
      const coordinates =
        choice?.image.geometry?.coordinates ?? choice?.image.computed_geometry?.coordinates;
      if (choice?.image.id && coordinates) {
        return {
          id: choice.image.id,
          lat: coordinates[1],
          lng: coordinates[0],
          countryCode: choice.city.countryCode,
          city: choice.city.name,
        };
      }
    }

    throw new NoImageryError();
  }

  private async fetchCityImages(city: City): Promise<MapillaryImage[] | null> {
    const url = new URL(`${MAPILLARY_API}/images`);
    url.searchParams.set('bbox', bboxFor(city));
    url.searchParams.set('is_pano', 'true');
    url.searchParams.set('limit', '50');
    url.searchParams.set('fields', MAPILLARY_IMAGE_FIELDS);
    url.searchParams.set('access_token', this.token);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(url.toString(), {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      });
      const text = await response.text();
      let parsed: MapillaryImage[] | (MapillaryErrorBody & { data?: MapillaryImage[] }) = {};
      try {
        parsed = JSON.parse(text) as
          | MapillaryImage[]
          | (MapillaryErrorBody & { data?: MapillaryImage[] });
      } catch {
        return null;
      }

      if (Array.isArray(parsed)) {
        return response.ok ? parsed : null;
      }
      if (isInvalidTokenResponse(response.status, parsed)) {
        throw new InvalidTokenError();
      }
      if (!response.ok) return null;
      return Array.isArray(parsed.data) ? parsed.data : null;
    } catch (error) {
      if (error instanceof InvalidTokenError) throw error;
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

class DemoProvider implements LocationProvider {
  private readonly locations: Location[] = [
    { id: 'demo-tokyo', lat: 35.6812, lng: 139.7671, countryCode: 'JP', city: 'Tokyo' },
    { id: 'demo-paris', lat: 48.8566, lng: 2.3522, countryCode: 'FR', city: 'Paris' },
    { id: 'demo-new-york', lat: 40.7128, lng: -74.006, countryCode: 'US', city: 'New York' },
    { id: 'demo-sydney', lat: -33.8688, lng: 151.2093, countryCode: 'AU', city: 'Sydney' },
    { id: 'demo-berlin', lat: 52.52, lng: 13.405, countryCode: 'DE', city: 'Berlin' },
    { id: 'demo-cape-town', lat: -33.9249, lng: 18.4241, countryCode: 'ZA', city: 'Cape Town' },
    { id: 'demo-mumbai', lat: 19.076, lng: 72.8777, countryCode: 'IN', city: 'Mumbai' },
    { id: 'demo-sao-paulo', lat: -23.5505, lng: -46.6333, countryCode: 'BR', city: 'Sao Paulo' },
    { id: 'demo-vancouver', lat: 49.2827, lng: -123.1207, countryCode: 'CA', city: 'Vancouver' },
    { id: 'demo-singapore', lat: 1.3521, lng: 103.8198, countryCode: 'SG', city: 'Singapore' },
  ];

  async pick(excludeImageIds: readonly string[], lastCountryCode: string | null): Promise<Location> {
    const unused = this.locations.filter((entry) => !excludeImageIds.includes(entry.id));
    const candidates = unused.length > 0 ? unused : this.locations;
    const differentCountry = candidates.filter((entry) => entry.countryCode !== lastCountryCode);
    const finalCandidates = differentCountry.length > 0 ? differentCountry : candidates;
    const picked = finalCandidates[Math.floor(Math.random() * finalCandidates.length)];
    if (!picked) throw new NoImageryError();
    return picked;
  }
}

export function createProvider(env: Env, token: string): LocationProvider {
  if (env.IMAGE_PROVIDER === 'demo') return new DemoProvider();
  return new MapillaryProvider(token);
}
