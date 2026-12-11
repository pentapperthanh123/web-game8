import type { WeatherMode } from '@shared/types';
import { getWindowTimePhase, isWindowTimeMode, WINDOW_TIME_RULES } from '@shared/windowTimePhase';
import type { WindowTimeMode, WindowTimeScene } from '@shared/windowTimePhase';

/**
 * The current scene outside the bar window. Re-reads the clock once per clock minute, so callers can ask every
 * frame for free. The mode is `auto` (real clock) unless the Admin or a `?windowTime=dawn|day|sunset|night`
 * URL forces a phase for testing; a forced phase lasts until this page reloads, so OBS never stays stuck on it.
 */
const WINDOW_TIME_QUERY_PARAM = 'windowTime';

function readModeFromUrl(): WindowTimeMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const value = new URLSearchParams(window.location.search).get(WINDOW_TIME_QUERY_PARAM);
    return isWindowTimeMode(value) ? value : 'auto';
  } catch {
    return 'auto';
  }
}

let mode: WindowTimeMode = readModeFromUrl();
let weatherMode: WeatherMode = 'auto';

const WEATHER_TO_WINDOW_TIME: Partial<Record<WeatherMode, WindowTimeMode>> = {
  clear: 'day',
  sunset: 'sunset',
  cozy_night: 'night',
};

function resolveEffectiveTimeMode(): WindowTimeMode {
  if (mode !== 'auto') return mode;
  return WEATHER_TO_WINDOW_TIME[weatherMode] ?? 'auto';
}

let scene: WindowTimeScene = getWindowTimePhase(new Date(), resolveEffectiveTimeMode());
/** Clock minute (epoch minutes) the scene was read in: a new minute re-reads it, right as the clock ticks over. */
let sceneMinute = Math.floor(Date.now() / WINDOW_TIME_RULES.REFRESH_MS);

export function getWindowWeatherMode(): WeatherMode {
  return weatherMode;
}

export function setWindowWeatherMode(nextWeatherMode: WeatherMode): void {
  if (nextWeatherMode === weatherMode) return;
  weatherMode = nextWeatherMode;
  scene = getWindowTimePhase(new Date(), resolveEffectiveTimeMode());
}

export function getWindowTimeMode(): WindowTimeMode {
  return mode;
}

export function setWindowTimeMode(nextMode: WindowTimeMode): void {
  if (nextMode === mode) return;
  mode = nextMode;
  scene = getWindowTimePhase(new Date(), resolveEffectiveTimeMode());
}

export function getWindowTimeScene(nowMs: number = Date.now()): WindowTimeScene {
  const minute = Math.floor(nowMs / WINDOW_TIME_RULES.REFRESH_MS);
  if (minute !== sceneMinute) {
    sceneMinute = minute;
    scene = getWindowTimePhase(new Date(nowMs), resolveEffectiveTimeMode());
  }
  return scene;
}
