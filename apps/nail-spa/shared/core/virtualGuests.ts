import { SPA_SERVICES } from '../constants/services';
import type { ServiceCategoryFilter, SpaService, Viewer } from './types';

const VIRTUAL_NICKNAMES = [
  'Mây Hồng',
  'Bé Dâu',
  'Kem Bơ',
  'Linh Lan',
  'Sữa Chua',
  'Mochi',
  'Bông Gòn',
  'Trà Đào',
  'Cún Con',
  'Thỏ Ngọc',
  'Hoa Mai',
  'Su Kem',
];

const VIRTUAL_ID_PREFIX = 'virtual_';

let virtualCounter = 0;

export function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function createVirtualViewer(): Viewer {
  virtualCounter += 1;
  const nickname = pickRandom(VIRTUAL_NICKNAMES);
  return { id: `${VIRTUAL_ID_PREFIX}${Date.now()}_${virtualCounter}`, nickname };
}

export function isVirtualViewerId(viewerId: string): boolean {
  return viewerId.startsWith(VIRTUAL_ID_PREFIX);
}

export function getServicesByFilter(filter: ServiceCategoryFilter): SpaService[] {
  if (filter === 'all') return SPA_SERVICES;
  return SPA_SERVICES.filter((service) => service.category === filter);
}

export function pickRandomService(filter: ServiceCategoryFilter = 'all'): SpaService {
  return pickRandom(getServicesByFilter(filter));
}

export function createRandomNickname(): string {
  const suffix = Math.floor(Math.random() * 900) + 100;
  return `${pickRandom(VIRTUAL_NICKNAMES)} ${suffix}`;
}
