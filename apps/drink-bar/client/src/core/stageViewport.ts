import { useSyncExternalStore } from 'react';
import { STAGE_METRICS } from '@shared/config';

const BASE_LOBBY_ROWS = 4;
export const LOBBY_SLOTS_PER_ROW = 3;
const LOBBY_LANES = 2;
const FIRST_CENTER_ROW_INDEX = 2;

export const EXTENDED_LOBBY_LAYOUT = {
  /** Base 4 rows nudge smoothly over the first 160px of extra viewport height. */
  SPREAD_RAMP_EXTRA_PX: 160,
  /** Row 3 baseline Y coordinate from LANE_ROWS. */
  ROW3_BASE_TOP_Y: 884,
  /** Maximum downward shift for Row 3 on tall viewports before extra rows begin. */
  ROW3_MAX_SPREAD_PX: 12,
  /** Vertical spacing between staggered extra rows (row 4+): dense enough to fit full floor cleanly. */
  EXTRA_ROW_STEP_Y: 48,
  /** Space reserved at mat bottom for last-row nameplates, overflow chip, syntax pill, and rim. */
  BOTTOM_RESERVE_PX: 116,
  /** Upper bound on visible standing rows to cover full max queue without degrading FPS. */
  MAX_EXTENDED_ROWS: 14,
} as const;

export interface VisibleLobbyCapacity {
  rowCount: number;
  maxPerLane: number;
  centerSlots: number;
  totalSlots: number;
}

/**
 * Computes how many staggered waiting rows and center-aisle slots fit on the lobby mat.
 * Center aisle fills even rows from row 2 downward behind the active counter customer.
 */
export function resolveVisibleLobbyCapacity(stageLogicalHeight: number): VisibleLobbyCapacity {
  const safeHeight = Math.max(STAGE_METRICS.HEIGHT, stageLogicalHeight);
  const extra = safeHeight - STAGE_METRICS.HEIGHT;
  const ramp = Math.min(1, extra / EXTENDED_LOBBY_LAYOUT.SPREAD_RAMP_EXTRA_PX);
  const row3Top = Math.round(
    EXTENDED_LOBBY_LAYOUT.ROW3_BASE_TOP_Y + EXTENDED_LOBBY_LAYOUT.ROW3_MAX_SPREAD_PX * ramp
  );
  const maxRowTop = safeHeight - EXTENDED_LOBBY_LAYOUT.BOTTOM_RESERVE_PX;
  const availableBelowRow3 = Math.max(0, maxRowTop - row3Top);
  const extraRows = Math.floor(availableBelowRow3 / EXTENDED_LOBBY_LAYOUT.EXTRA_ROW_STEP_Y);
  const rowCount = Math.min(EXTENDED_LOBBY_LAYOUT.MAX_EXTENDED_ROWS, BASE_LOBBY_ROWS + extraRows);
  const maxPerLane = rowCount * LOBBY_SLOTS_PER_ROW;
  const centerSlots = rowCount > FIRST_CENTER_ROW_INDEX ? Math.floor((rowCount - 1) / 2) : 0;

  return {
    rowCount,
    maxPerLane,
    centerSlots,
    totalSlots: maxPerLane * LOBBY_LANES + centerSlots,
  };
}

let currentLogicalHeight: number = STAGE_METRICS.HEIGHT;
const listeners = new Set<() => void>();

export function getStageLogicalHeight(): number {
  return currentLogicalHeight;
}

export function setStageLogicalHeight(nextHeight: number): void {
  const normalized = Math.max(STAGE_METRICS.HEIGHT, Math.round(nextHeight));
  if (normalized === currentLogicalHeight) return;
  currentLogicalHeight = normalized;
  listeners.forEach((listener) => listener());
}

function subscribeStageViewport(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useStageLogicalHeight(): number {
  return useSyncExternalStore(subscribeStageViewport, getStageLogicalHeight, getStageLogicalHeight);
}

