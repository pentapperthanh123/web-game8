import { useEffect, useState } from 'react';

/** Current time in ms, refreshed every `intervalMs` (for clocks and progress bars). */
export function useNow(intervalMs: number, isEnabled = true): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isEnabled) return undefined;
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, isEnabled]);

  return now;
}
