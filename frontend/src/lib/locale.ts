import type { LanguageCode } from '@/i18n/types';

export function getLanguageLocale(language: LanguageCode) {
  switch (language) {
    case 'fr':
      return 'fr-FR';
    case 'es':
      return 'es-ES';
    case 'it':
      return 'it-IT';
    case 'de':
      return 'de-DE';
    case 'pt':
      return 'pt-PT';
    case 'nl':
      return 'nl-NL';
    case 'ru':
      return 'ru-RU';
    case 'no':
      return 'nb-NO';
    case 'ja':
      return 'ja-JP';
    case 'zh':
      return 'zh-CN';
    case 'ar':
      return 'ar';
    case 'en':
    default:
      return 'en-US';
  }
}

export function formatDateForLanguage(language: LanguageCode, value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(getLanguageLocale(language));
}
