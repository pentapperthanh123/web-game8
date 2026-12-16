import type { ActiveSession } from '@shared/core/types';

/**
 * Whether the active session's guest is in her station seat. The engine starts the session clock when
 * she sits (startedAt in the past); this window may see her walker arrive a moment before that
 * snapshot comes back from the host, so its own arrival counts too.
 */
let locallyArrivedTicketId: string | null = null;

export function markStationArrival(ticketId: string): void {
  locallyArrivedTicketId = ticketId;
}

export function isGuestSeated(active: ActiveSession, nowMs: number): boolean {
  return active.startedAt <= nowMs || locallyArrivedTicketId === active.customer.ticketId;
}
