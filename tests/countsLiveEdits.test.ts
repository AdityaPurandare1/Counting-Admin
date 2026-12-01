/**
 * Guard: the Counts screen changes a live audit only through Kount's own functions.
 *
 * Background. A quantity edit was a raw UPDATE of kount_entries.qty: the last writer won, so a
 * manager correcting a row silently erased what a phone had just added to it. kount_set_count takes
 * the number the screen showed and refuses when the stored one has moved. It also carries Kount's
 * rule that managers and corporate may correct counts for as long as the audit is live.
 *
 * Closing Count 1 was a raw UPDATE of count_phase too, so a desktop close never computed the
 * variance or built the recount list, and count1_closed_at was stamped later, on review -> count2.
 * kount_close_count1 does all three, as the phone's close does.
 *
 * Asserted against source text, like rpcErrors.test.ts, so the screen need not be rendered.
 *
 * Run with:  npm test
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let passed = 0;
let failed = 0;

function check(label: string, cond: boolean, detail?: unknown) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}`);
    if (detail !== undefined) console.log('        ', detail);
  }
}

console.log('Counts: live-audit edits go through Kount functions');

const src = readFileSync(join('src', 'screens', 'Counts.tsx'), 'utf-8');
const live = src.split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'));
const code = live.join('\n');

check('a quantity edit calls kount_set_count', /supabase\.rpc\('kount_set_count'/.test(code));
check('and passes the number the row showed as p_expected_qty', /p_expected_qty:\s*expectedQty/.test(code));
check('the row hands its own qty over as the expected number', /onEditQty\(entry\.id,\s*v,\s*entry\.qty\)/.test(code));
check(
  'no raw UPDATE of an entry\'s qty is left',
  !/from\('kount_entries'\)\.update\(\{\s*qty/.test(code),
  live.filter((l) => /kount_entries'\)\.update\(\{\s*qty/.test(l)),
);
check('a conflict is told to the user, not swallowed', /res\?\.conflict/.test(code));

check('closing Count 1 calls kount_close_count1', /supabase\.rpc\('kount_close_count1'/.test(code));
check(
  'count1_closed_at is never overwritten on review -> count2 (only filled when null)',
  !/patch\.count1_closed_at\s*=/.test(code) && /\.is\('count1_closed_at',\s*null\)/.test(code),
);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
