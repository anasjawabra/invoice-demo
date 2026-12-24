// Check emitted labels, including escaped Unicode and template text. Normalization
// regexes are RegExp nodes, never display strings. Do not strip their ranges.
import assert from 'node:assert/strict';
import { build } from 'vite';
import { parseAst } from 'rollup/parseAst';

const marks = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed]/u;
function strings(code, check) {
  const stack = [parseAst(code)];
  while (stack.length) {
    const node = stack.pop();
    if (node.type === 'Literal' && typeof node.value === 'string') check(node.value);
    if (node.type === 'TemplateElement') check(node.value.cooked ?? node.value.raw);
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) { for (const entry of child) if (entry?.type) stack.push(entry); }
      else if (child?.type) stack.push(child);
    }
  }
}
const probe=[];
strings('const normalization = /[\\u064b-\\u065f]/g; const title = "\\u0645\\u064f";', s=>probe.push(marks.test(s)));
assert.deepEqual(probe,[true]);

const result = await build({ logLevel:'error', build:{write:false} });
const bad = [];
let chunks=0, arabic=0;
for (const {output} of [result].flat()) for (const file of output) {
  const check = value => {
    if (/[\u0621-\u064a]/.test(value)) arabic++;
    const i = value.search(marks);
    if (i >= 0) bad.push([file.fileName,value.slice(Math.max(0,i-22),i+22)]);
  };
  if (file.type === 'chunk') { chunks++; strings(file.code,check); }
  else if (/\.(html|css)$/.test(file.fileName)) {
    const text = String(file.source).replace(/&#(x[0-9a-f]+|\d+);/gi, (_,n)=>String.fromCodePoint(parseInt(n.replace(/^x/i,''),/^x/i.test(n)?16:10)));
    check(text);
  }
}
assert.ok(chunks && arabic,'Expected compiled Arabic UI text');
assert.equal(bad.length,0,JSON.stringify(bad.slice(0,12)));
console.log('Built Arabic UI text passed across '+chunks+' JS chunks and '+arabic+' Arabic strings/assets.');
