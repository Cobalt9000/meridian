import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const scoreFormatter = new Intl.NumberFormat('en-US');

export function formatScore(value: number): string {
  return scoreFormatter.format(Math.round(value));
}

export function formatDistance(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return 'No guess';
  if (km < 1) return `${Math.max(0, Math.round(km * 1000))} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  if (km < 1000) return `${Math.round(km)} km`;
  return `${scoreFormatter.format(Math.round(km))} km`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

let displayNames: Intl.DisplayNames | null = null;

export function countryName(countryCode: string): string {
  try {
    displayNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return displayNames.of(countryCode) ?? countryCode;
  } catch {
    return countryCode;
  }
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural;
}

export function placeLabel(countryCode: string): string {
  return `${countryCode} · ${countryName(countryCode)}`;
}
