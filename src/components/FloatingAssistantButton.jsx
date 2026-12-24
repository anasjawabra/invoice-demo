import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../context/I18nContext';
import { useAccess } from '../context/AuthContext';
import SystemIcon from '../finance/components/SystemIcon';
import '../styles/assistant.css';

export default function FloatingAssistantButton() {
  const { lang } = useI18n();
  const { can } = useAccess();
  const loc = useLocation();

  if (!can('smart_reports') || ['/assistant', '/smart-reports'].some(path => loc.pathname.startsWith(path))) return null;

  const label = lang === 'ar' ? 'ناقش مع المساعد' : 'Discuss with the assistant';
  return (
    <Link className="iim-assistant-launch" to="/assistant" state={{ assistantFrom: loc.pathname + loc.search + loc.hash }} aria-label={label} title={label}>
      <SystemIcon name="assistant" size={20} /><span>{label}</span>
    </Link>
  );
}
