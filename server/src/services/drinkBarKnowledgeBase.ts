import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface ShopMeta {
  name: string;
  hostName: string;
  summaryVi: string;
  summaryEn: string;
  outOfMenuRuleVi?: string;
  outOfMenuRuleEn?: string;
}

interface OfficialMenu {
  vi: readonly string[];
  en: readonly string[];
}

interface KnowledgeTopic {
  id: string;
  keywords: readonly string[];
  factVi: string;
  factEn: string;
}

interface DrinkBarKnowledgeData {
  shop: ShopMeta;
  officialMenu?: OfficialMenu;
  topics: readonly KnowledgeTopic[];
}

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const KNOWLEDGE_FILE_PATH = path.resolve(CURRENT_DIR, '../../data/drinkbar-knowledge.json');
const MAX_MATCHED_TOPICS = 3;

let cachedData: DrinkBarKnowledgeData | null = null;
let cachedMtimeMs = -1;

function foldText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Load static shop knowledge JSON with mtime caching so edits take effect without restart. */
export function loadDrinkBarKnowledge(): DrinkBarKnowledgeData | null {
  if (!existsSync(KNOWLEDGE_FILE_PATH)) return null;
  try {
    const mtimeMs = statSync(KNOWLEDGE_FILE_PATH).mtimeMs;
    if (cachedData && mtimeMs === cachedMtimeMs) {
      return cachedData;
    }
    const raw = readFileSync(KNOWLEDGE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DrinkBarKnowledgeData;
    if (!parsed?.shop || !Array.isArray(parsed.topics)) {
      return null;
    }
    cachedData = parsed;
    cachedMtimeMs = mtimeMs;
    return cachedData;
  } catch {
    return null;
  }
}

/** Retrieve shop summary, strict canonical menu + out-of-menu rule, and matching FAQ facts. */
export function retrieveShopKnowledge(
  comment: string,
  language: 'EN' | 'VI'
): string[] {
  const data = loadDrinkBarKnowledge();
  if (!data) return [];

  const summary = language === 'EN' ? data.shop.summaryEn : data.shop.summaryVi;
  const outOfMenuRule =
    language === 'EN' ? data.shop.outOfMenuRuleEn : data.shop.outOfMenuRuleVi;
  const menuLines = language === 'EN' ? data.officialMenu?.en : data.officialMenu?.vi;

  const foldedComment = foldText(comment);
  const scored: Array<{ topic: KnowledgeTopic; score: number }> = [];

  for (const topic of data.topics) {
    let score = 0;
    for (const kw of topic.keywords) {
      if (foldedComment.includes(foldText(kw))) {
        score += 1;
      }
    }
    if (score > 0) {
      scored.push({ topic, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const topFacts = scored
    .slice(0, MAX_MATCHED_TOPICS)
    .map(({ topic }) => (language === 'EN' ? topic.factEn : topic.factVi));

  return [
    summary,
    ...(outOfMenuRule ? [outOfMenuRule] : []),
    ...(Array.isArray(menuLines) ? menuLines : []),
    ...topFacts,
  ].filter(Boolean);
}
