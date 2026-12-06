import { cn } from '@/lib/utils';

export function Logo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="relative grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" fill="none" stroke="#2a3a48" strokeWidth="1.4" />
          <circle cx="16" cy="16" r="6" fill="none" stroke="#2a3a48" strokeWidth="1.4" />
          <path d="M16 3.5 19.2 16 16 28.5 12.8 16Z" fill="#5eead4" />
          <path d="M3.5 16 16 12.8 28.5 16 16 19.2Z" fill="#2dd4bf" opacity="0.5" />
          <circle cx="16" cy="16" r="2" fill="#070a0f" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[1.35rem] font-semibold tracking-[-0.03em] text-chalk">
          meridian<span className="text-mint">.</span>
        </span>
      )}
    </span>
  );
}
