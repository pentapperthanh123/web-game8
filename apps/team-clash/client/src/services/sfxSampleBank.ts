import {
  SFX_ASSET_BASE_PATH,
  SFX_ASSET_FILE_EXTENSION,
  SFX_ASSET_IDS,
} from '../../../shared/constants/clashConfig';
import type { SfxAssetId, SfxAssetStatusMap, SfxSourceKind } from '../../../shared/types/clash';

/** Decoding needs a context; an offline one works before the user gesture that unlocks audio. */
const DECODE_SAMPLE_RATE = 48000;
/** Dev servers answer a missing file with the SPA's index.html (200): that is not audio. */
const HTML_CONTENT_TYPE = 'text/html';

function createStatusMap(kind: SfxSourceKind): SfxAssetStatusMap {
  const map = {} as SfxAssetStatusMap;
  for (const id of SFX_ASSET_IDS) {
    map[id] = kind;
  }
  return map;
}

export function resolveSfxAssetUrl(id: SfxAssetId): string {
  return `${SFX_ASSET_BASE_PATH}${id}${SFX_ASSET_FILE_EXTENSION}`;
}

/** Downloads one file; any failure (404, offline, HTML fallback page) resolves to null. */
async function fetchAudioBytes(id: SfxAssetId): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(resolveSfxAssetUrl(id));
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes(HTML_CONTENT_TYPE)) return null;
    return await response.arrayBuffer();
  } catch {
    return null;
  }
}

function createDecodeContext(): OfflineAudioContext | null {
  if (typeof OfflineAudioContext === 'undefined') return null;
  try {
    return new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
  } catch {
    return null;
  }
}

/**
 * Hybrid SFX cache: real `.mp3` files from `public/sfx/` decoded into AudioBuffers at startup.
 * An effect whose file is missing or undecodable is marked SYNTH and keeps the built-in synth.
 * Never throws and never logs: a missing file is a normal, supported setup.
 */
class SfxSampleBank {
  private readonly buffers = new Map<SfxAssetId, AudioBuffer>();
  private readonly status: SfxAssetStatusMap = createStatusMap('LOADING');
  private loadStarted = false;

  /** Starts fetching + decoding every file once; later calls are no-ops. */
  public load(): void {
    if (this.loadStarted) return;
    this.loadStarted = true;

    const decodeCtx = typeof fetch === 'function' ? createDecodeContext() : null;
    for (const id of SFX_ASSET_IDS) {
      if (!decodeCtx) {
        this.status[id] = 'SYNTH';
        continue;
      }
      void this.loadOne(decodeCtx, id);
    }
  }

  private async loadOne(decodeCtx: BaseAudioContext, id: SfxAssetId): Promise<void> {
    const bytes = await fetchAudioBytes(id);
    if (!bytes) {
      this.status[id] = 'SYNTH';
      return;
    }
    try {
      // AudioBuffers are not tied to the context that decoded them: the live context plays them.
      this.buffers.set(id, await decodeCtx.decodeAudioData(bytes));
      this.status[id] = 'FILE';
    } catch {
      this.status[id] = 'SYNTH';
    }
  }

  /** The decoded file, or null when this effect uses the synth (missing / still loading). */
  public get(id: SfxAssetId): AudioBuffer | null {
    return this.buffers.get(id) ?? null;
  }

  /** Snapshot for the Admin status dots. */
  public getStatus(): SfxAssetStatusMap {
    return { ...this.status };
  }
}

export const sfxSampleBank = new SfxSampleBank();
