import { useEffect, useState } from 'react';
import { MODEL_URLS } from '../constants/scene';
import { loadGltf, loadStationModel, type ModelSource } from '../core/modelLoader';
import { countTriangles } from '../scene/models/modelKit';
import { STATION_MODEL_SOURCES } from '../scene/models/useStationModel';

export interface ModelStatus {
  fileName: string;
  source: ModelSource;
  triangles: number;
}

const CHARACTER_URLS = [MODEL_URLS.TECHNICIAN, MODEL_URLS.CUSTOMER];

function fileNameOf(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

async function readStatuses(): Promise<ModelStatus[]> {
  const stations = STATION_MODEL_SOURCES.map(async (source) => {
    const model = await loadStationModel(source);
    return { fileName: `${fileNameOf(source.url)} › ${source.nodeName}`, source: model.source, triangles: countTriangles(model.root) };
  });
  const characters = CHARACTER_URLS.map(async (url): Promise<ModelStatus> => {
    const gltf = await loadGltf(url);
    return { fileName: fileNameOf(url), source: gltf ? 'glb' : 'procedural', triangles: gltf ? countTriangles(gltf.scene) : 0 };
  });
  return Promise.all([...stations, ...characters]);
}

/** GLB vs procedural status of the station groups and rigged characters (shares the loader cache). */
export function useModelStatuses(): ModelStatus[] {
  const [statuses, setStatuses] = useState<ModelStatus[]>([]);

  useEffect(() => {
    let isCancelled = false;
    void readStatuses().then((next) => {
      if (!isCancelled) setStatuses(next);
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  return statuses;
}

export function useModelSourceSummary(): string {
  return useModelStatuses()
    .map((status) => `${status.fileName}: ${status.source} · ${status.triangles} tris`)
    .join('\n');
}
