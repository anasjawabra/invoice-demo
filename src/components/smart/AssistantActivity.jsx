import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import AppIcon from '../AppIcon';
import AgentGlow from '../AgentGlow';

export default function AssistantActivity({ busy, stages, title, L, onStop }) {
  const [minimized, setMinimized] = useState(false);
  const panel = useRef(null);
  const id = busy?.msgId;
  useEffect(() => { setMinimized(false); }, [id]);
  useEffect(() => {
    if (!id || minimized) return undefined;
    const previous = document.activeElement, root = document.getElementById('root'), wasInert = root?.inert;
    if (root) root.inert = true;
    panel.current?.focus();
    return () => { if (root) root.inert = wasInert; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [id, minimized]);
  if (!busy) return null;
  const current = stages.find(s => s.status === 'active');
  function onKeyDown(event) {
    if (event.key === 'Escape') { event.preventDefault(); setMinimized(true); }
    if (event.key === 'Tab') {
      const buttons = [...panel.current.querySelectorAll('button:not(:disabled)')], first = buttons[0], last = buttons.at(-1);
      if (event.shiftKey && [first, panel.current].includes(document.activeElement)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && [last, panel.current].includes(document.activeElement)) { event.preventDefault(); first?.focus(); }
    }
  }
  return createPortal(minimized ? <aside className="iim-agent-mini" dir={L('rtl', 'ltr')}><button onClick={() => setMinimized(false)}><AppIcon name="assistant" size={24}/><span>{L('المساعد يعمل الآن', 'Assistant is working')}<small>{current?.label || title}</small></span></button></aside> : <div className="iim-agent-overlay" dir={L('rtl', 'ltr')}>
    <section className="iim-agent-panel" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="iim-agent-title" aria-describedby="iim-agent-stage" onKeyDown={onKeyDown}>
      <div className="iim-agent-eyebrow"><i/>{L('المساعد يعمل الآن', 'Assistant is working')}</div>
      <AgentGlow/>
      <h2 id="iim-agent-title">{L('نعمل على طلبك', 'Working on your request')}</h2>
      <p>{title}</p>
      <p id="iim-agent-stage" role="status" aria-live="polite">{current?.label}</p>
      <ol className="iim-agent-stages" aria-label={L('مراحل التنفيذ', 'Execution stages')}>{stages.map(s => <li key={s.id} data-state={s.status} aria-current={s.status === 'active' ? 'step' : undefined}><AppIcon name={s.status === 'completed' ? 'check' : 'circle'} size={16}/><span>{s.label}</span></li>)}</ol>
      <footer><button onClick={() => setMinimized(true)}>{L('تصغير المتابعة', 'Minimize')}</button><button onClick={onStop}>{L('إيقاف', 'Stop')}</button></footer>
    </section>
  </div>, document.body);
}
