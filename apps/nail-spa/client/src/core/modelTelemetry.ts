import { MODEL_URLS } from '@shared/constants/scene';
import type { ModelStatus } from '@shared/protocol';
import { loadGltf, loadStationModel } from './modelLoader';
import { countTriangles } from '../scene/models/modelKit';
import { STATION_MODEL_SOURCES } from '../scene/models/useStationModel';

const CHARACTER_URLS = [MODEL_URLS.TECHNICIAN, MODEL_URLS.CUSTOMER];

function fileNameOf(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

/** GLB vs procedural status of the station groups and rigged characters (shares the loader cache). */
export async function readModelStatuses(): Promise<ModelStatus[]> {
  const stations = STATION_MODEL_SOURCES.map(async (source): Promise<ModelStatus> => {
    const model = await loadStationModel(source);
    return { fileName: `${fileNameOf(source.url)} › ${source.nodeName}`, source: model.source, triangles: countTriangles(model.root) };
  });
  const characters = CHARACTER_URLS.map(async (url): Promise<ModelStatus> => {
    const gltf = await loadGltf(url);
    return { fileName: fileNameOf(url), source: gltf ? 'glb' : 'procedural', triangles: gltf ? countTriangles(gltf.scene) : 0 };
  });
  return Promise.all([...stations, ...characters]);
}
