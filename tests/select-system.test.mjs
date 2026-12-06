import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Select from '../src/components/ui/Select.jsx';
const html = renderToStaticMarkup(React.createElement(Select, { id: 'source', name: 'source', value: 'a', disabled: true, 'aria-label': 'Revenue source', 'aria-describedby': 'help', onChange() {} }, React.createElement('option', { value: 'a' }, 'Municipal fees')));
for (const value of ['<select', 'ui-select', 'id="source"', 'name="source"', 'disabled=""', 'aria-label="Revenue source"', 'aria-describedby="help"', 'selected=""']) assert(html.includes(value), value);
const multi = renderToStaticMarkup(React.createElement(Select, { multiple: true, defaultValue: ['a'] }, React.createElement('option', { value: 'a' }, 'A')));
assert(multi.includes('ui-select--list') && multi.includes('multiple=""'));
let files = 0;
function scan(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, e.name); if(e.isDirectory()) scan(file); else if(file.endsWith('.jsx') && !file.endsWith(path.join('ui', 'Select.jsx'))) { const source = fs.readFileSync(file, 'utf8').replace(/\/\/[^\n]*/g, ''); assert(!/<select\b/.test(source), file); if(source.includes('<Select')) files++; } } }
scan('src');assert(files > 0, 'The app uses shared selects; every JSX source is checked for raw selects.');
console.log('Shared select coverage, native form semantics, disabled state, labels and multiple selection passed.');
