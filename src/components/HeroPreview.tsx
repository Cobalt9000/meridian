import { Clock3, Compass, MapPin, Users } from 'lucide-react';
import { Badge } from '@/components/ui';

export function HeroPreview() {
  return (
    <div className="relative overflow-hidden rounded-[26px] border border-white/[0.09] bg-[#081018] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]">
      <div className="absolute inset-0">
        <svg
          viewBox="0 0 640 400"
          className="h-full w-full"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#102c2d" />
              <stop offset="55%" stopColor="#0b1b20" />
              <stop offset="100%" stopColor="#070d12" />
            </linearGradient>
            <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#182229" />
              <stop offset="100%" stopColor="#0b1116" />
            </linearGradient>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="35%" stopColor="#070a0f" stopOpacity="0" />
              <stop offset="100%" stopColor="#070a0f" stopOpacity="0.86" />
            </linearGradient>
            <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5eead4" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#5eead4" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect width="640" height="400" fill="url(#sky)" />
          <circle cx="470" cy="96" r="58" fill="#5eead4" opacity="0.08" />
          <circle cx="470" cy="96" r="27" fill="#a7f3e8" opacity="0.18" />
          <rect x="0" y="200" width="640" height="200" fill="url(#glow)" />

          {/* distant skyline */}
          <g fill="#0c1a1f" opacity="0.9">
            <rect x="212" y="158" width="34" height="58" />
            <rect x="254" y="144" width="25" height="72" />
            <rect x="288" y="168" width="44" height="48" />
            <rect x="346" y="150" width="30" height="66" />
            <rect x="388" y="164" width="48" height="52" />
          </g>
          <g fill="#5eead4" opacity="0.22">
            <rect x="226" y="172" width="3" height="4" />
            <rect x="262" y="158" width="3" height="4" />
            <rect x="300" y="180" width="3" height="4" />
            <rect x="354" y="166" width="3" height="4" />
            <rect x="402" y="178" width="3" height="4" />
          </g>

          {/* mountains */}
          <path d="M0 206 90 154l64 52 72-38 96 44 84-40 78 42 74-48 82 44v28H0Z" fill="#0c1b20" />
          <path d="M0 214 88 174l64 40 84-26 92 34 82-28 92 32 76-30 62 30v24H0Z" fill="#09141a" />

          {/* street */}
          <rect x="0" y="218" width="640" height="182" fill="#0a1116" />
          <path d="M0 400 265 232h110L640 400Z" fill="url(#road)" />
          <path d="M151 400 285 232h14L190 400Z" fill="#1c282f" opacity="0.8" />
          <path d="M489 400 341 232h14L528 400Z" fill="#1c282f" opacity="0.8" />

          {/* road centre dashes */}
          <g fill="#d8e4e8" opacity="0.5">
            <path d="M316 238h8l1 13h-10z" />
            <path d="M314 266h12l2 20h-16z" />
            <path d="M312 304h16l3 26h-22z" />
            <path d="M309 348h22l4 34h-30z" />
          </g>

          {/* buildings left */}
          <g>
            <rect x="0" y="112" width="150" height="190" fill="#081116" />
            <rect x="18" y="138" width="34" height="43" rx="2" fill="#0e2226" />
            <rect x="62" y="138" width="34" height="43" rx="2" fill="#5eead4" opacity="0.18" />
            <rect x="106" y="138" width="26" height="43" rx="2" fill="#0e2226" />
            <rect x="18" y="192" width="34" height="43" rx="2" fill="#5eead4" opacity="0.1" />
            <rect x="62" y="192" width="34" height="43" rx="2" fill="#0e2226" />
            <rect x="106" y="192" width="26" height="43" rx="2" fill="#0e2226" />
            <rect x="0" y="254" width="150" height="9" fill="#0d1a1f" />
            <rect x="0" y="300" width="188" height="68" fill="#070f13" />
            <rect x="24" y="314" width="66" height="9" rx="3" fill="#5eead4" opacity="0.2" />
            <rect x="24" y="330" width="42" height="6" rx="3" fill="#1d3640" />
          </g>

          {/* buildings right */}
          <g>
            <rect x="486" y="126" width="154" height="176" fill="#091217" />
            <rect x="506" y="150" width="30" height="38" rx="2" fill="#0e2226" />
            <rect x="544" y="150" width="30" height="38" rx="2" fill="#5eead4" opacity="0.14" />
            <rect x="582" y="150" width="30" height="38" rx="2" fill="#0e2226" />
            <rect x="506" y="198" width="30" height="38" rx="2" fill="#0e2226" />
            <rect x="544" y="198" width="30" height="38" rx="2" fill="#0e2226" />
            <rect x="582" y="198" width="30" height="38" rx="2" fill="#5eead4" opacity="0.1" />
            <rect x="452" y="292" width="188" height="76" fill="#070f13" />
            <rect x="482" y="310" width="78" height="9" rx="3" fill="#5eead4" opacity="0.18" />
            <rect x="482" y="326" width="50" height="6" rx="3" fill="#1d3640" />
          </g>

          {/* street lamps */}
          <g stroke="#24343c" strokeWidth="2">
            <path d="M192 400V255" />
            <path d="M192 255h34" />
            <path d="M458 400V255" />
            <path d="M458 255h-34" />
          </g>
          <circle cx="228" cy="256" r="3" fill="#f5c451" opacity="0.9" />
          <circle cx="424" cy="256" r="3" fill="#f5c451" opacity="0.9" />
          <path d="M0 400h640v-6H0Z" fill="#05090c" />
          <rect width="640" height="400" fill="url(#fade)" />
        </svg>
      </div>

      <div className="relative flex min-h-[420px] flex-col justify-between p-4 sm:min-h-[460px] sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="glass-soft flex items-center gap-2 rounded-full px-3 py-1.5">
            <Compass className="h-3.5 w-3.5 text-mint" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-chalk">
              Round 2 <span className="text-muted-2">/ 5</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="glass-soft flex items-center gap-2 rounded-full px-3 py-1.5">
              <Users className="h-3.5 w-3.5 text-sky" />
              <span className="text-[10px] font-semibold text-chalk">4</span>
            </div>
            <div className="glass-soft flex items-center gap-2 rounded-full px-3 py-1.5">
              <Clock3 className="h-3.5 w-3.5 text-gold" />
              <span className="font-mono text-[10px] font-semibold text-chalk">1:42</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2">
          <div className="relative grid h-14 w-14 place-items-center">
            <span className="absolute inset-0 rounded-full border border-mint/30 animate-pulse-soft" />
            <span className="absolute inset-2 rounded-full border border-mint/50" />
            <span className="relative grid h-8 w-8 place-items-center rounded-full border border-mint/60 bg-ink/80 text-mint shadow-[0_0_24px_rgba(94,234,212,0.35)] backdrop-blur">
              <MapPin className="h-4 w-4" />
            </span>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="glass-soft max-w-[190px] rounded-2xl p-3">
            <Badge tone="mint" className="mb-2">
              Live room
            </Badge>
            <p className="font-display text-sm font-medium leading-tight text-chalk">
              Read the street.
              <br />
              Drop your pin.
            </p>
          </div>

          <div className="glass-soft w-[124px] rounded-2xl p-2">
            <div className="relative h-[74px] overflow-hidden rounded-xl bg-[#0a1218]">
              <svg viewBox="0 0 120 74" className="h-full w-full" aria-hidden="true">
                <g stroke="#1b2a33" strokeWidth="1">
                  <path d="M0 18h120M0 42h120M0 62h120M22 0v74M58 0v74M92 0v74" />
                </g>
                <path d="M8 64 35 42 58 48 78 22 112 14" stroke="#2dd4bf" strokeWidth="2" fill="none" strokeLinecap="round" />
                <circle cx="112" cy="14" r="4" fill="#5eead4" />
                <circle cx="112" cy="14" r="8" fill="none" stroke="#5eead4" strokeOpacity="0.35" />
              </svg>
            </div>
            <p className="mt-1.5 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-muted-2">
              your guess
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
