import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { MODEL_NODE_NAMES, MODEL_URLS } from '@shared/constants/scene';
import { cloneWithMaterials, loadStationModel, type LoadedModel, type StationModelSource } from '../../core/modelLoader';
import { buildFacialStation } from './facialBedModel';
import { buildHairWashStation } from './hairWashStationModel';
import { buildNailStation } from './nailStationModel';
import { buildSpaTools } from './spaPropsModel';

export const HAIR_WASH_MODEL: StationModelSource = {
  url: MODEL_URLS.HAIR_WASH_STATION,
  nodeName: MODEL_NODE_NAMES.HAIR_WASH_ROOT,
  buildFallback: buildHairWashStation,
};

export const NAIL_STATION_MODEL: StationModelSource = {
  url: MODEL_URLS.NAIL_STATION,
  nodeName: MODEL_NODE_NAMES.NAIL_ROOT,
  buildFallback: buildNailStation,
};

export const FACIAL_STATION_MODEL: StationModelSource = {
  url: MODEL_URLS.STATION_PROPS,
  nodeName: MODEL_NODE_NAMES.FACIAL_ROOT,
  buildFallback: buildFacialStation,
};

export const SPA_TOOLS_MODEL: StationModelSource = {
  url: MODEL_URLS.STATION_PROPS,
  nodeName: MODEL_NODE_NAMES.TOOLS_ROOT,
  buildFallback: buildSpaTools,
};

/** Every furniture group of the three station GLBs, in display order. */
export const STATION_MODEL_SOURCES: StationModelSource[] = [NAIL_STATION_MODEL, HAIR_WASH_MODEL, FACIAL_STATION_MODEL, SPA_TOOLS_MODEL];

/** Resolves a station model (GLB group or procedural fallback). Null while loading. */
export function useStationModel(source: StationModelSource): LoadedModel | null {
  const [model, setModel] = useState<LoadedModel | null>(null);

  useEffect(() => {
    let isCancelled = false;
    void loadStationModel(source).then((loaded) => {
      if (!isCancelled) setModel(loaded);
    });
    return () => {
      isCancelled = true;
    };
  }, [source]);

  return model;
}

/**
 * Fresh clone of one named prop from spa_tools (prop_cucumber, prop_gold_mask, tool_*),
 * recentred so each prop can be placed independently. Materials are cloned too, so a
 * station can retint its copy.
 */
export function useSpaPropClone(name: string): THREE.Object3D | null {
  const props = useStationModel(SPA_TOOLS_MODEL);
  const [clone, setClone] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    const source = props?.root.getObjectByName(name);
    if (source) setClone(cloneWithMaterials(source));
  }, [props, name]);

  return clone;
}
