// ============================================
// 1. CONFIGURATION
// ============================================

const MAX_ROWS = 50;

const question = $('When Executed by Another Workflow')
  .first().json.question;

const rows = $input.all()
  .map(i => i.json)
  .filter(r => r && Object.keys(r).length);

const out = {
  question,
  sql: '',
  logged_at: new Date().toISOString(),
  result: '[]',
  row_count: 0,
  shown_count: 0,
  truncated: false
};

function finish(status, message) {
  return [{
    json: { ...out, status, message }
  }];
}


// ============================================
// 2. CHECK VALIDATION RESULT
// ============================================

let v;

try {
  v = $('Query Validation').itemMatching(0).json;
} catch {
  return finish(
    'blocked',
    'Could not verify which query produced this result.'
  );
}

if (v.unsupported === true) {
  return finish(
    'unsupported',
    'The requested data is unavailable.'
  );
}

if (v.valid !== true || !v.sql) {
  return finish(
    'blocked',
    'The query did not pass validation.'
  );
}

out.sql = v.sql;


// ============================================
// 3. CHECK EMPTY RESULTS
// ============================================

if (!rows.length) {
  return finish(
    'no_rows',
    'No records matched the requested filters.'
  );
}


// ============================================
// 4. PRESERVE DATABASE EVIDENCE
// ============================================

const missing = x => x == null || x === '';

const shown = rows.slice(0, MAX_ROWS);

out.row_count = rows.length;
out.shown_count = shown.length;
out.truncated = shown.length < rows.length;
out.result = JSON.stringify(shown);


// ============================================
// 5. DATA QUALITY CHECKS
// ============================================

if (rows.every(r => Object.values(r).every(missing))) {
  return finish(
    'missing_data',
    'The query returned only missing values.'
  );
}

const notes = [];

if (out.truncated) {
  notes.push(
    'Showing ' + shown.length + ' of ' +
    rows.length + ' returned rows. ' +
    'This is a partial result.'
  );
}

if (shown.some(r => Object.values(r).some(missing))) {
  notes.push(
    'Missing values are unavailable. ' +
    'Do not treat them as zero.'
  );
}


// ============================================
// 6. RETURN FORMATTED RESULT
// ============================================

return finish(
  'ok',
  notes.join(' ') || 'Use only the returned figures.'
);
