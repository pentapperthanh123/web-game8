import type { DrinkCategoryId } from '../types';
import type { DrinkCategoryMeta } from './types';

export const DRINK_CATEGORIES: readonly DrinkCategoryMeta[] = [
  {
    id: 'coffee',
    icon: '☕',
    slideTitleVi: 'CÀ PHÊ',
    slideTitleEn: 'COFFEE',
    tabLabelVi: 'Cà phê',
    tabLabelEn: 'Coffee',
    pillBg: '#F9EFE2',
    headerBg: '#F6DFC5',
  },
  {
    id: 'milktea',
    icon: '🍵',
    slideTitleVi: 'TRÀ SỮA',
    slideTitleEn: 'MILK TEA',
    tabLabelVi: 'Trà sữa',
    tabLabelEn: 'Milk Tea',
    pillBg: '#FFF4E8',
    headerBg: '#FCE3C8',
  },
  {
    id: 'fruit_tea',
    icon: '🍑',
    slideTitleVi: 'TRÀ TRÁI CÂY',
    slideTitleEn: 'FRUIT TEA',
    tabLabelVi: 'Trà trái cây',
    tabLabelEn: 'Fruit Tea',
    pillBg: '#F1F9F5',
    headerBg: '#D8F1E5',
  },
  {
    id: 'soda',
    icon: '🥤',
    slideTitleVi: 'SODA',
    slideTitleEn: 'SODA',
    tabLabelVi: 'Soda',
    tabLabelEn: 'Soda',
    pillBg: '#EEF3FF',
    headerBg: '#D6E2FF',
  },
  {
    id: 'smoothie',
    icon: '🥭',
    slideTitleVi: 'SINH TỐ',
    slideTitleEn: 'SMOOTHIE',
    tabLabelVi: 'Sinh tố',
    tabLabelEn: 'Smoothie',
    pillBg: '#FFF6E8',
    headerBg: '#FCE6B8',
  },
  {
    id: 'juice',
    icon: '🍊',
    slideTitleVi: 'NƯỚC ÉP',
    slideTitleEn: 'JUICE',
    tabLabelVi: 'Nước ép',
    tabLabelEn: 'Juice',
    pillBg: '#FFF1EA',
    headerBg: '#FFD9C4',
  },
] as const;

export const DRINK_CATEGORY_MAP: Record<DrinkCategoryId, DrinkCategoryMeta> = {
  coffee: DRINK_CATEGORIES[0],
  milktea: DRINK_CATEGORIES[1],
  fruit_tea: DRINK_CATEGORIES[2],
  soda: DRINK_CATEGORIES[3],
  smoothie: DRINK_CATEGORIES[4],
  juice: DRINK_CATEGORIES[5],
};
