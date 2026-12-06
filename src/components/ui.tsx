import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn, initials } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-mint text-ink font-semibold shadow-[0_10px_30px_-10px_rgba(94,234,212,0.55)] hover:bg-[#7df0de] active:bg-[#4fdecd] disabled:bg-mint/40 disabled:text-ink/60 disabled:shadow-none',
  secondary:
    'bg-white/[0.07] text-chalk border border-white/10 hover:bg-white/[0.11] active:bg-white/[0.08] disabled:text-muted-2',
  ghost: 'text-muted hover:text-chalk hover:bg-white/[0.06] disabled:text-muted-2',
  outline:
    'border border-white/15 text-chalk hover:border-mint/50 hover:text-mint hover:bg-mint/[0.06] disabled:text-muted-2 disabled:border-white/10',
  danger:
    'bg-ember/15 text-ember border border-ember/25 hover:bg-ember/20 disabled:opacity-50',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 rounded-lg px-3 text-[13px]',
  md: 'h-11 rounded-xl px-4 text-sm',
  lg: 'h-12 rounded-xl px-5 text-[15px]',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-mint/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:cursor-not-allowed',
        SIZES[size],
        VARIANTS[variant],
        className,
      )}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...props}
      aria-label={label}
      title={label}
      className={cn(
        'inline-grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-ink/50 text-muted backdrop-blur transition-colors hover:border-white/20 hover:text-chalk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/70',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn('inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/15 border-t-mint', className)}
    />
  );
}

export function Avatar({
  name,
  color,
  size = 'md',
  className,
  muted = false,
}: {
  name: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  muted?: boolean;
}) {
  const dimensions = {
    xs: 'h-6 w-6 text-[9px]',
    sm: 'h-8 w-8 text-[11px]',
    md: 'h-10 w-10 text-xs',
    lg: 'h-14 w-14 text-base',
  }[size];

  const style: CSSProperties = {
    color: muted ? '#8794a7' : color,
    backgroundColor: muted ? 'rgba(255,255,255,0.05)' : `${color}1f`,
    borderColor: muted ? 'rgba(255,255,255,0.08)' : `${color}45`,
  };

  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full border font-semibold tracking-wide',
        dimensions,
        className,
      )}
      style={style}
      aria-hidden="true"
    >
      {initials(name) || '?'}
    </span>
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'mint' | 'gold' | 'rose';
  className?: string;
}) {
  const tones = {
    neutral: 'border-white/10 bg-white/[0.04] text-muted',
    mint: 'border-mint/25 bg-mint/10 text-mint',
    gold: 'border-gold/30 bg-gold/10 text-gold',
    rose: 'border-ember/25 bg-ember/10 text-ember',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ErrorNote({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border border-ember/25 bg-ember/[0.08] px-3.5 py-3 text-[13px] leading-relaxed text-[#ffb3bf]',
        className,
      )}
    >
      {children}
    </div>
  );
}
