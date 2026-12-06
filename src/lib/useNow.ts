import { useEffect, useState } from 'react';

/** Ticks a wall clock corrected by the server's clock offset. */
export function useNow(serverOffset: number, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now() + serverOffset);

  useEffect(() => {
    setNow(Date.now() + serverOffset);
    const timer = window.setInterval(() => {
      setNow(Date.now() + serverOffset);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [serverOffset, intervalMs]);

  return now;
}
