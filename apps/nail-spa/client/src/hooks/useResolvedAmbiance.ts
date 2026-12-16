import { useEffect, useState } from 'react';
import { resolveAmbiance } from '@shared/constants/themes';
import type { ResolvedAmbianceId } from '@shared/core/types';
import { useSpaStore } from '../store/spaStore';

const AUTO_AMBIANCE_CHECK_MS = 60_000;

/** "Tự động (theo giờ)" re-evaluates once a minute; fixed choices resolve directly. */
export function useResolvedAmbiance(): ResolvedAmbianceId {
  const ambianceId = useSpaStore((state) => state.snapshot.settings.ambianceId);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (ambianceId !== 'auto') return undefined;
    const timer = setInterval(() => setNow(new Date()), AUTO_AMBIANCE_CHECK_MS);
    return () => clearInterval(timer);
  }, [ambianceId]);

  return resolveAmbiance(ambianceId, now);
}
