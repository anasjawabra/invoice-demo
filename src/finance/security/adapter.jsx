import { useAuth as useIimAuth, useAccess } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { request } from '../../api/client';

export function useLang() {
  const { lang } = useI18n();
  return { lang, t: (ar, en) => lang === 'en' ? en : ar };
}
export function useAuth() {
  const auth = useIimAuth(), access = useAccess();
  return { ...auth, readOnly: access.readOnly, refresh: access.refresh };
}
export function accessRequest(path, body) {
  return request(body === undefined ? 'GET' : 'POST', `/admin/${path}`, body);
}
