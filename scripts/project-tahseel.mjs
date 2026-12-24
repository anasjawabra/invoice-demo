// Run against complete, pre-resolved invoice families. See docs/tahseel-v1.md.
// Each line is independent. No cross-partition joins or accumulating issue cache.
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { mapTahseel } from '../server/tahseel.js';

let sequence = 0;
let version;
try {
  const lines = createInterface({input:process.stdin, crlfDelay:Infinity});
  for await (const line of lines) {
    if (!line.trim()) continue;
    sequence++;
    const batch = JSON.parse(line.replace(/^\uFEFF/, ''));
    if (typeof batch.partitionId !== 'string' || !batch.partitionId.trim() ||
        typeof batch.version !== 'string' || !batch.version.trim()) throw new Error();
    version ??= batch.version;
    if (batch.version !== version) throw new Error();
    const result = mapTahseel(batch);
    const output = JSON.stringify({partitionId:batch.partitionId,...result}) + '\n';
    if (!process.stdout.write(output)) await once(process.stdout,'drain');
  }
  if (!sequence) throw new Error();
} catch {
  // An exception from JSON.parse can include confidential source text.
  process.stderr.write('Tahseel projection failed at partition ' + sequence + '. Discard this run.\n');
  process.exitCode = 1;
  process.stdin.destroy();
}
