import React from 'react';
import Select from '../ui/Select';
import { useL } from '../../utils/bi';

// A view option, not a filter: changing or clearing filters never resets it.
export default function SortField({ value, onChange, options, id = 'list-sort' }) {
  const { L, ar } = useL();
  return <div className="ft-field ft-field--sort">
    <label className="ft-label" htmlFor={id}>{L('Sort', 'الترتيب')}</label>
    <Select id={id} className="ft-ctl ft-ctl--select" value={value} onChange={e => onChange(e.target.value)}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label ?? (ar ? o.ar : o.en)}</option>)}
      {!options.some(o => o.value === value) && <option value={value}>{L('Custom', 'مخصّص')}</option>}
    </Select>
  </div>;
}
