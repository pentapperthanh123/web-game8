import { useEffect, useState } from 'react';
import { readModelStatuses } from '../core/modelTelemetry';

/** One line per station group / rigged character: GLB or procedural, and its triangle count. */
export function useModelSourceSummary(): string {
  const [summary, setSummary] = useState('');

  useEffect(() => {
    let isCancelled = false;
    void readModelStatuses().then((statuses) => {
      if (isCancelled) return;
      setSummary(statuses.map((status) => `${status.fileName}: ${status.source} · ${status.triangles} tris`).join('\n'));
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  return summary;
}
