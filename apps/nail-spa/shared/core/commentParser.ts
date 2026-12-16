import { SPA_SERVICE_BY_ID, SPA_SERVICES, STAGE_GUIDE_KEYWORDS } from '../constants/services';
import type { SpaService } from './types';

const DIACRITIC_MARKS = /[̀-ͯ]/g;
const NON_WORD_CHARS = /[^a-z0-9\s]/g;
const MULTI_SPACE = /\s+/g;

/** "Gội đầu BỒ KẾT!!" -> "goi dau bo ket" */
export function normalizeComment(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(DIACRITIC_MARKS, '')
    .replace(/đ/g, 'd')
    .replace(NON_WORD_CHARS, ' ')
    .replace(MULTI_SPACE, ' ')
    .trim();
}

interface KeywordEntry {
  keyword: string;
  service: SpaService;
}

// Longest keyword first so "goi dau bo ket" wins over the generic "goi dau"
const KEYWORD_INDEX: KeywordEntry[] = SPA_SERVICES.flatMap((service) =>
  service.keywords.map((keyword) => ({ keyword: normalizeComment(keyword), service }))
).sort((a, b) => b.keyword.length - a.keyword.length);

function containsPhrase(haystack: string, phrase: string): boolean {
  return ` ${haystack} `.includes(` ${phrase} `);
}

/**
 * Quick booking by menu number: the whole comment is "2", "so 2" or "dv 2" (the board numbers the
 * keywords 1..N). Only a bare number counts, so chat like "2 ban oi" never books by accident.
 */
const MENU_NUMBER_COMMENT = /^(?:so |dv )?(\d{1,2})$/;

function matchMenuNumber(normalized: string): SpaService | null {
  const match = MENU_NUMBER_COMMENT.exec(normalized);
  if (!match) return null;
  const entry = STAGE_GUIDE_KEYWORDS[Number(match[1]) - 1];
  return entry ? (SPA_SERVICE_BY_ID[entry.serviceId] ?? null) : null;
}

export function matchServiceFromComment(text: string): SpaService | null {
  const normalized = normalizeComment(text);
  if (!normalized) return null;
  const byNumber = matchMenuNumber(normalized);
  if (byNumber) return byNumber;
  const hit = KEYWORD_INDEX.find((entry) => containsPhrase(normalized, entry.keyword));
  return hit?.service ?? null;
}

export function commentHasAnyPhrase(text: string, phrases: string[]): boolean {
  const normalized = normalizeComment(text);
  return phrases.some((phrase) => containsPhrase(normalized, normalizeComment(phrase)));
}
