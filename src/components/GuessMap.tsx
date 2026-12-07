import { useEffect, useRef, useState } from 'react';
import type { Feature, LineString } from 'geojson';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { Loader2, MapPinned, RefreshCw } from 'lucide-react';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLng, PublicPlayer, PublicReveal } from '@shared/types';
import { Button } from '@/components/ui';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const MAP_STYLES = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  light: 'https://tiles.openfreemap.org/styles/positron',
} as const;

function guessMarkerElement(color: string, title: string, mine = false): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'guess-pin';
  element.title = title;
  element.style.background = color;
  element.style.boxShadow = `0 0 0 1.5px ${color}, 0 0 0 5px rgb(var(--ink) / 0.55), 0 4px 16px rgba(0,0,0,0.5)`;
  if (mine) {
    element.style.width = '26px';
    element.style.height = '26px';
    element.style.borderWidth = '4px';
  }
  return element;
}

function answerMarkerElement(): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'answer-pin';
  const dot = document.createElement('span');
  dot.style.cssText = 'width:7px;height:7px;border-radius:999px;background:#5eead4;';
  element.appendChild(dot);
  element.title = 'The answer';
  return element;
}

export function GuessMap({
  phase,
  roundIndex,
  draft,
  myGuess,
  players,
  reveal,
  disabled,
  expanded,
  onPick,
}: {
  phase: 'playing' | 'reveal';
  roundIndex: number;
  draft: LatLng | null;
  myGuess: LatLng | null;
  players: PublicPlayer[];
  reveal: PublicReveal | null;
  disabled: boolean;
  expanded: boolean;
  onPick: (guess: LatLng) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const moduleRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const onPickRef = useRef(onPick);
  const pickEnabledRef = useRef(!disabled);
  const theme = useTheme();

  const [loaded, setLoaded] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [retry, setRetry] = useState(0);

  onPickRef.current = onPick;
  pickEnabledRef.current = !disabled;

  useEffect(() => {
    let cancelled = false;
    let localMap: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let loadTimeout = 0;
    let didLoad = false;
    setLoaded(false);
    setMapError(false);

    void (async () => {
      try {
        const maplibregl = await import('maplibre-gl');
        if (cancelled || !containerRef.current) return;
        moduleRef.current = maplibregl;
        maplibregl.setWorkerUrl(maplibreWorkerUrl);

        const map = new maplibregl.Map({
          container: containerRef.current,
          style: MAP_STYLES[theme],
          center: [12, 20],
          zoom: 1.15,
          minZoom: 0,
          maxZoom: 12,
          attributionControl: false,
          dragRotate: false,
          renderWorldCopies: true,
        });
        localMap = map;
        mapRef.current = map;
        map.touchZoomRotate.disableRotation();
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
        // The map lives in a flex panel that changes size (expand, reveal,
        // window resize). ResizeObserver keeps the canvas in sync smoothly
        // instead of guessing with timers.
        resizeObserver = new ResizeObserver(() => map.resize());
        resizeObserver.observe(containerRef.current);
        map.on('load', () => {
          if (cancelled) return;
          didLoad = true;
          window.clearTimeout(loadTimeout);
          setMapError(false);
          setLoaded(true);
          map.resize();
          // Keep the required attribution available but collapsed so it
          // doesn't cover the small map and eat clicks.
          const attribution = containerRef.current?.querySelector('details.maplibregl-ctrl-attrib');
          if (attribution instanceof HTMLDetailsElement) {
            attribution.open = false;
            attribution.classList.remove('maplibregl-compact-show');
          }
        });

        map.on('click', (event) => {
          if (!pickEnabledRef.current) return;
          onPickRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng });
        });

        loadTimeout = window.setTimeout(() => {
          if (!cancelled && !didLoad) setMapError(true);
        }, 20_000);
      } catch {
        if (!cancelled) setMapError(true);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimeout);
      resizeObserver?.disconnect();
      for (const marker of markersRef.current) marker.remove();
      markersRef.current = [];
      localMap?.remove();
      if (mapRef.current === localMap) mapRef.current = null;
    };
  }, [retry, theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.getCanvas().style.cursor = disabled ? 'grab' : 'crosshair';
  }, [disabled, loaded]);

  useEffect(() => {
    if (!loaded || phase !== 'playing') return;
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ center: [12, 20], zoom: 1.15, duration: 600 });
  }, [roundIndex, loaded, phase]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = moduleRef.current;
    if (!map || !maplibregl || !loaded) return;

    for (const marker of markersRef.current) marker.remove();
    markersRef.current = [];

    if (map.getLayer('reveal-line')) map.removeLayer('reveal-line');
    if (map.getSource('reveal-line')) map.removeSource('reveal-line');

    if (phase === 'playing') {
      const point = myGuess ?? draft;
      if (point) {
        const element = guessMarkerElement('#5eead4', myGuess ? 'Your locked guess' : 'Your guess', true);
        const marker = new maplibregl.Marker({ element, anchor: 'center' })
          .setLngLat([point.lng, point.lat])
          .addTo(map);
        markersRef.current.push(marker);
      }
      return;
    }

    if (!reveal) return;

    const answer = new maplibregl.Marker({
      element: answerMarkerElement(),
      anchor: 'center',
    })
      .setLngLat([reveal.location.lng, reveal.location.lat])
      .addTo(map);
    markersRef.current.push(answer);

    const playerMap = new Map(players.map((player) => [player.id, player]));
    const features: Feature<LineString>[] = [];

    for (const result of reveal.results) {
      if (!result.guess) continue;
      const player = playerMap.get(result.playerId);
      const color = player?.color ?? '#8794a7';
      const element = guessMarkerElement(color, player?.name ?? 'Player');
      const marker = new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat([result.guess.lng, result.guess.lat])
        .addTo(map);
      markersRef.current.push(marker);

      features.push({
        type: 'Feature',
        properties: { color },
        geometry: {
          type: 'LineString',
          coordinates: [
            [result.guess.lng, result.guess.lat],
            [reveal.location.lng, reveal.location.lat],
          ],
        },
      });
    }

    if (features.length > 0) {
      map.addSource('reveal-line', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features },
      });
      map.addLayer({
        id: 'reveal-line',
        type: 'line',
        source: 'reveal-line',
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#5eead4'],
          'line-width': 1.6,
          'line-opacity': 0.62,
          'line-dasharray': [2, 2],
        },
      });
    }
  }, [loaded, phase, draft, myGuess, reveal, players]);

  useEffect(() => {
    if (!loaded || phase !== 'reveal' || !reveal) return;
    const map = mapRef.current;
    const maplibregl = moduleRef.current;
    if (!map || !maplibregl) return;

    const timer = window.setTimeout(() => {
      if (!mapRef.current) return;
      map.resize();

      const points: [number, number][] = [[reveal.location.lng, reveal.location.lat]];
      for (const result of reveal.results) {
        if (result.guess) points.push([result.guess.lng, result.guess.lat]);
      }

      if (points.length < 2) {
        map.easeTo({ center: points[0], zoom: 4.2, duration: 900 });
        return;
      }

      const bounds = new maplibregl.LngLatBounds();
      for (const point of points) bounds.extend(point);
      const narrow = window.innerWidth < 768;
      map.fitBounds(bounds, {
        padding: {
          top: 90,
          bottom: narrow ? Math.round(window.innerHeight * 0.48) : 110,
          left: narrow ? 48 : 430,
          right: narrow ? 48 : 100,
        },
        maxZoom: 6,
        duration: 950,
      });
    }, 360);

    return () => window.clearTimeout(timer);
  }, [loaded, phase, reveal]);

  return (
    <div
      className={cn(
        'guess-map relative h-full w-full overflow-hidden rounded-[inherit] bg-night',
        expanded && 'is-large',
        expanded && phase === 'reveal' && 'is-reveal',
      )}
    >
      <div ref={containerRef} className="h-full w-full" />

      {!loaded && !mapError && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-night">
          <div className="flex flex-col items-center gap-2.5">
            <Loader2 className="h-5 w-5 animate-spin text-mint" />
            <span className="text-[11px] text-muted-2">Loading map…</span>
          </div>
        </div>
      )}

      {mapError && (
        <div className="absolute inset-0 grid place-items-center bg-night px-5">
          <div className="text-center">
            <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-xl border border-edge bg-tint">
              <MapPinned className="h-4 w-4 text-muted" />
            </span>
            <p className="text-[12px] font-medium text-chalk">The map didn't load.</p>
            <p className="mt-1 text-[10.5px] text-muted-2">OpenFreeMap may be having a moment.</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => setRetry((value) => value + 1)}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Retry
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
