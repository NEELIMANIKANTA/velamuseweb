// No imports on purpose: model.ts and plantBased.ts use this, and i18n.ts imports model.ts.

/** Languages with translated client-facing labels; anything else shows English. */
export type LangCode = 'en' | 'hi' | 'fr' | 'es';

/** The consultation language as a code: the intake list says English, Hindi, Spanish or French (native names work too). */
export function langCode(language?: string | null): LangCode {
  const l = (language ?? '').trim();
  if (/^(hindi|हिन्दी|हिंदी)/i.test(l)) return 'hi';
  if (/^(french|fran[çc]ais)/i.test(l)) return 'fr';
  if (/^(spanish|espa[ñn]ol|castellano)/i.test(l)) return 'es';
  return 'en';
}
