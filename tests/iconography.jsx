// Real component states that are conditional or belong to dormant screens.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider, useI18n } from '../src/context/I18nContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import { RecordHeader, Section } from '../src/components/record/RecordPage';
import { PpDelta } from '../src/components/revenue/RevenueUI';
import PdfPreview from '../src/components/record/PdfPreview';
import TraceBlock from '../src/components/ai/TraceBlock';
import ToolCallCard from '../src/components/ai/ToolCallCard';
import { TargetSliders } from '../src/components/CFOControlPanel';
import UISymbol from '../src/components/UISymbol';
import FileTypeIcon from '../src/components/FileTypeIcon';
import { putFile } from '../src/data/enforcementStore';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '../src/styles/variables.css';
import '../src/styles/global.css';
import '../src/styles/ai-process.css';
import '../src/styles/revenue.css';
import '../src/styles/record.css';
import '../src/styles/app-foundation.css';
import '../src/styles/ui-completion.css';
const pdf = await (await fetch('/samples/enforcement-orders/EN-5026-multi_partial_refs.pdf')).arrayBuffer();
await putFile('icon-audit-pdf', { name: 'Audit.pdf', bytes: pdf, type: 'application/pdf' });
function Gallery() {
  const { t } = useI18n();
  return <main className="content"><h1>Iconography component review</h1>
    <section className="card card-pad" id="file-icons">{['pdf', 'docx', 'sheet', 'csv', 'pptx', 'image', 'unknown'].map(kind => <span key={kind} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: 12 }}><FileTypeIcon kind={kind} />{kind}</span>)}</section>
    <section className="card card-pad" id="symbols">{['menu', 'close', 'target', 'check', 'sparkles', 'handoff', 'refresh', 'expand'].map(name => <span key={name} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: 12 }}><UISymbol name={name} />{name}</span>)}</section>
    <RecordHeader title="Record" crumbs={[{ label: 'Invoices', to: '/invoices' }, { label: 'Record' }]} />
    <Section id="disclosure" title="Disclosure" secondary><p>Expanded content</p></Section>
    <section className="card card-pad">{[1, -1, 0].map(value => <PpDelta key={value} change={{ calculable: true, value }} />)}</section>
    <section id="document"><PdfPreview doc={{ id: 'icon-audit-pdf', name: 'Audit.pdf', format: 'pdf' }} /></section>
    <TraceBlock block={{ type: 'thought', text: { en: 'Reviewing evidence', zh: '检查证据', ar: 'مراجعة الأدلة' } }} done />
    <ToolCallCard tool="audit_check" request={{ verified: true, missing: false }} response={{ verified: true, missing: false }} latency={1} running={false} />
    <TargetSliders assumptions={{ revenueGrowthPct: 0, collectionRateDelta: 0, expenseGrowthPct: 0 }} savedScenarios={[{ id: 'audit', name: 'Audit scenario' }]} t={t} onChange={() => {}} onLoadScenario={() => {}} onDeleteScenario={() => {}} onScenarioSelect={() => {}} onReset={() => {}} onSaveScenario={() => {}} />
  </main>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><ThemeProvider><I18nProvider><Gallery /></I18nProvider></ThemeProvider></MemoryRouter>);
