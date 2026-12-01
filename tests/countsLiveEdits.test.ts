/**
 * Guard: the desktop changes a live audit only through Kount's own functions.
 *
 * Background. A quantity edit was a raw UPDATE of kount_entries.qty: the last writer won, so a
 * manager correcting a row silently erased what a phone had just added to it. kount_set_count takes
 * the number the screen showed and refuses when the stored one has moved. It also carries Kount's
 * rule that managers and corporate may correct counts for as long as the audit is live. The add
 * path's duplicate merge was a read-then-write of qty with the same race; kount_add_count adds in
 * one statement.
 *
 * Closing was raw UPDATEs too. A desktop Count 1 close never computed the variance or built the
 * recount list; a desktop Count 2 close/submit never recomputed the variance, so once Count 1 wrote
 * an interim report it stayed as the final one (the daily job only fills audits with none).
 * kount_close_count1 / kount_close_count2 do it the way the phone does.
 *
 * Asserted against source text, like rpcErrors.test.ts, so the screens need not be rendered.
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

/** Source with // and * comment lines removed, kept multi-line so chained calls can be matched across lines. */
const codeOf = (file: string) =>
  readFileSync(join('src', 'screens', file), 'utf-8')
    .split('\n')
    .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    .join('\n');

console.log('Desktop live-audit writes go through Kount functions');

const counts = codeOf('Counts.tsx');
const variance = codeOf('Variance.tsx');

// quantity edits
check('a quantity edit calls kount_set_count', /supabase\.rpc\('kount_set_count'/.test(counts));
check('and passes the number the row showed as p_expected_qty', /p_expected_qty:\s*expectedQty/.test(counts));
check(
  'the expected number is captured when editing begins, not read at blur',
  /onFocus=\{\(\)\s*=>\s*\{\s*shownQty\.current\s*=/.test(counts) && /onEditQty\(entry\.id,\s*v,\s*shownQty\.current\)/.test(counts),
);
check('a conflict is told to the user, not swallowed', /res\?\.conflict/.test(counts));

// no raw qty writes anywhere on these screens (matched across line breaks in a chain)
const rawQty = /from\('kount_entries'\)\s*\.update\(\{\s*qty/;
check('no raw UPDATE of an entry\'s qty is left in Counts', !rawQty.test(counts));
check('the duplicate-add merge goes through kount_add_count', /supabase\.rpc\('kount_add_count'/.test(counts));

// closes
check('Counts closes Count 1 with kount_close_count1', /supabase\.rpc\('kount_close_count1'/.test(counts));
check('Counts closes Count 2 / submits after Count 1 with kount_close_count2', /supabase\.rpc\('kount_close_count2'/.test(counts));
check('advancing Count 2 to final goes through that close, not a raw phase flip', /if\s*\(next === 'final'\)\s*\{\s*await submitAudit\(\)/.test(counts));
check(
  'count1_closed_at is never overwritten on review -> count2 (only filled when null)',
  !/patch\.count1_closed_at\s*=/.test(counts) && /\.is\('count1_closed_at',\s*null\)/.test(counts),
);
check('Variance closes Count 1 with kount_close_count1', /supabase\.rpc\('kount_close_count1'/.test(variance));
check(
  'and no longer flips count_phase to review itself',
  !/update\(\{\s*count_phase:\s*'review'/.test(variance),
);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
