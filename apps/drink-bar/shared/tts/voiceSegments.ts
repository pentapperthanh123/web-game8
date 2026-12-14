import {
  getBaristaGroupEmotion,
  getBaristaPhrases,
  getSegmentTemplates,
  type BaristaPhraseGroup,
  type StaticTtsPhrase,
} from '../baristaVoice';
import { SPOKEN_TOPPING_RULES } from '../config';
import { getRecipeLabel, MENU_RECIPE_LIST } from '../recipes';
import { getToppingLabel, TOPPING_LIST } from '../toppings';
import type { Language, RecipeId, ToppingId } from '../types';
import type { TtsEmotion } from './types';

/**
 * Composed lines: when a personalized line cannot be synthesized in time, the barista says it from pre-rendered
 * pieces of the same voice ("Chốt đơn nha!" + "một ly Trà vải" + "thêm trân châu đen" + "Có liền nha!").
 * Every piece is a static phrase on the server, so a composed line plays instantly with zero network calls.
 */
export interface ComposedLine {
  emotion: TtsEmotion;
  segments: string[];
}

function pick(list: readonly string[]): string {
  return list[Math.floor(Math.random() * list.length)] ?? '';
}

export function drinkSegment(recipeId: RecipeId, language: Language): string {
  return getSegmentTemplates(language).drink.replace('{drink}', getRecipeLabel(recipeId, language, true));
}

export function toppingSegment(toppingId: ToppingId, language: Language): string {
  const label = getToppingLabel(toppingId, language);
  return getSegmentTemplates(language).topping.replace('{topping}', language === 'VI' ? label.toLowerCase() : label);
}

/** True when a topping list is long enough to be read as "full topping" (SPOKEN_TOPPING_RULES). */
export function isSpokenAsFullTopping(toppingCount: number): boolean {
  return toppingCount >= SPOKEN_TOPPING_RULES.FULL_TOPPING_MIN_COUNT;
}

/** "full topping" / "full toppings": said instead of a long topping list. */
export function getFullToppingWord(language: Language): string {
  return getSegmentTemplates(language).fullTopping;
}

/** "thêm full topping" / "with full toppings" piece. */
export function fullToppingSegment(language: Language): string {
  return getSegmentTemplates(language).topping.replace('{topping}', getFullToppingWord(language));
}

/** Intro + one piece per drink (+ its toppings for the first cup) + outro. */
export function composeCupLine(
  introGroup: BaristaPhraseGroup,
  outroGroup: BaristaPhraseGroup | null,
  recipeIds: readonly RecipeId[],
  toppings: readonly ToppingId[],
  language: Language
): ComposedLine {
  const segments = [pick(getBaristaPhrases(language, introGroup))];
  recipeIds.forEach((recipeId, index) => {
    segments.push(drinkSegment(recipeId, language));
    if (index !== 0 || toppings.length === 0) return;
    if (isSpokenAsFullTopping(toppings.length)) {
      segments.push(fullToppingSegment(language));
      return;
    }
    for (const toppingId of toppings) segments.push(toppingSegment(toppingId, language));
  });
  if (outroGroup) segments.push(pick(getBaristaPhrases(language, outroGroup)));
  return { emotion: getBaristaGroupEmotion(introGroup), segments };
}

/** A single generic static line (no names) for one kind of announcement. */
export function composeGenericLine(group: BaristaPhraseGroup, language: Language): ComposedLine {
  return { emotion: getBaristaGroupEmotion(group), segments: [pick(getBaristaPhrases(language, group))] };
}

/** Every per-drink / per-topping piece, both languages: registered with the server to be pre-rendered. */
export function buildMenuSegmentPhrases(): StaticTtsPhrase[] {
  const phrases: StaticTtsPhrase[] = [];
  for (const language of ['VI', 'EN'] as const) {
    for (const recipe of MENU_RECIPE_LIST) phrases.push({ language, emotion: 'normal', text: drinkSegment(recipe.id, language) });
    for (const topping of TOPPING_LIST) phrases.push({ language, emotion: 'normal', text: toppingSegment(topping.id, language) });
    phrases.push({ language, emotion: 'normal', text: fullToppingSegment(language) });
  }
  return phrases;
}
