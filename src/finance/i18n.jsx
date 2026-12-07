import { useI18n } from '../context/I18nContext';

// Finance's bilingual component API, backed by IIM's existing language state.
export function useLang() {
  const { lang, setLang } = useI18n();
  return { lang, setLang, t: (ar, en) => lang === 'ar' ? ar : en };
}
