import React, { useState } from 'react';
import { useI18n } from '../../context/I18nContext';
import AppIcon from '../AppIcon';
import { languageSwitchModel } from './headerModel';

// One action showing the destination language. Changing the language only updates the i18n context: the route, the query string,
// the filters and anything typed stay exactly where they are (nothing is navigated or remounted here).
export default function LanguageSwitch({ className = '' }) {
  const { lang, setLang } = useI18n();
  const model = languageSwitchModel(lang);
  const target = model.options.find((o) => !o.pressed);
  const [said, setSaid] = useState('');

  const choose = (code) => {
    if (code === model.options.find((o) => o.pressed)?.code) return;
    setLang(code);
    setSaid(model.announce(code));
  };

  return (
    <div className={`hd-lang ${className}`.trim()}>
      <button
        type="button"
        className="hd-lang__btn"
        aria-label={target.label}
        title={target.title}
        onClick={() => choose(target.code)}
      >
        <AppIcon name="language" size={20} />
        <span lang={target.htmlLang} dir={target.dir}>{target.full}</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">{said}</span>
    </div>
  );
}
