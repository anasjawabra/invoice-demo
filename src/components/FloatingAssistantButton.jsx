import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';
import { useAccess } from '../context/AuthContext';
import SystemIcon from '../finance/components/SystemIcon';
import '../styles/assistant.css';

export default function FloatingAssistantButton() {
  const { lang } = useI18n();
  const { can } = useAccess();
  const nav = useNavigate();
  const loc = useLocation();

  if (!can('smart_reports') || ['/assistant', '/smart-reports'].some(path => loc.pathname.startsWith(path))) return null;

  return (
    <button type="button" className="iim-assistant-launch" onClick={() => nav('/assistant', { state: { assistantFrom: loc.pathname + loc.search } })}>
      <SystemIcon name="assistant" size={24}/>{lang === 'ar' ? 'ناقش مع المساعد' : 'Discuss with the assistant'}
    </button>
  );
}
