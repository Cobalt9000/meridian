import { useEffect, useRef, useState } from 'react';
import type { Viewer } from 'mapillary-js';
import { Compass, Loader2, Move3d, RefreshCw, TriangleAlert } from 'lucide-react';
import 'mapillary-js/dist/mapillary.css';
import { Button } from '@/components/ui';

type PanoramaStatus = 'loading' | 'ready' | 'error';

export function Panorama({
  imageId,
  token,
}: {
  imageId: string;
  token: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<PanoramaStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const isDemo = imageId.startsWith('demo-');

  useEffect(() => {
    if (isDemo) {
      setStatus('ready');
      return;
    }
    if (!token.trim()) {
      setStatus('error');
      return;
    }

    let cancelled = false;
    let viewer: Viewer | null = null;
    let timeout = 0;
    setStatus('loading');

    void (async () => {
      try {
        const { Viewer: MapillaryViewer } = await import('mapillary-js');
        if (cancelled || !containerRef.current) return;

        viewer = new MapillaryViewer({
          accessToken: token,
          container: containerRef.current,
          imageId,
          component: {
            cover: false,
            attribution: true,
          },
        });

        viewer.on('image', () => {
          if (cancelled) return;
          window.clearTimeout(timeout);
          setStatus('ready');
        });

        timeout = window.setTimeout(() => {
          if (!cancelled) setStatus((current) => (current === 'ready' ? current : 'error'));
        }, 20_000);
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      try {
        viewer?.remove();
      } catch {
        // The viewer may already have torn itself down.
      }
    };
  }, [imageId, token, isDemo, attempt]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#060b10]">
      {isDemo ? (
        <DemoPanorama />
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}

      {!isDemo && status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#060b10]">
          <div className="flex flex-col items-center gap-3">
            <div className="relative grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
              <Loader2 className="h-5 w-5 animate-spin text-mint" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-chalk">Loading the street…</p>
              <p className="mt-1 text-[11px] text-muted-2">360° imagery via Mapillary</p>
            </div>
          </div>
        </div>
      )}

      {!isDemo && status === 'error' && (
        <div className="absolute inset-0 grid place-items-center bg-[#060b10] px-6">
          <div className="glass max-w-sm rounded-2xl p-5 text-center">
            <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl border border-gold/25 bg-gold/10">
              <TriangleAlert className="h-5 w-5 text-gold" />
            </span>
            <p className="text-sm font-semibold text-chalk">This street didn't load.</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
              The imagery token may be invalid, or Mapillary may be busy. Your guess map still
              works if you want to wait for the reveal.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => setAttempt((value) => value + 1)}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Try loading again
            </Button>
          </div>
        </div>
      )}

      {status === 'ready' && !isDemo && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-ink/65 px-3 py-1.5 text-[10.5px] text-muted backdrop-blur-md sm:flex">
          <Move3d className="h-3.5 w-3.5 text-mint" />
          Drag to look · follow the arrows to move
        </div>
      )}
    </div>
  );
}

function DemoPanorama() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#071114]">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_65%_60%_at_50%_30%,rgba(94,234,212,0.14),transparent_65%),radial-gradient(ellipse_50%_40%_at_80%_80%,rgba(96,165,250,0.1),transparent_70%)]" />
      <div className="absolute inset-0 bg-grid-fade bg-grid opacity-[0.18]" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink to-transparent" />
      <div className="absolute left-1/2 top-1/2 w-[min(90%,360px)] -translate-x-1/2 -translate-y-1/2">
        <div className="glass rounded-2xl p-5 text-center">
          <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl border border-mint/25 bg-mint/10">
            <Compass className="h-5 w-5 text-mint" />
          </span>
          <p className="font-display text-lg font-semibold text-chalk">Demo imagery</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            This server is using the built-in demo provider. Add a free Mapillary token to host
            real 360° street rounds.
          </p>
        </div>
      </div>
      <span className="absolute left-4 top-4 rounded-full border border-gold/25 bg-gold/10 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-gold">
        Demo mode
      </span>
    </div>
  );
}
