// ============================================
// 1. CONFIGURATION
// ============================================

const MAX_ROWS = 100;

const tables = new Set([
  'orders',
  'customers',
  'order_items',
  'products',
  'product_category_name_translation'
]);

const input = $input.first().json;

const sql = String(input.text || input.output || input.sql || '')
  .trim().replace(/^```(?:sql)?\s*/i, '').replace(/```$/, '')
  .trim().replace(/;$/, '').trim();

function stop(reason, unsupported = false) {
  return [{ json: { valid: false, unsupported, sql: '', reason } }];
}


// ============================================
// 2. CHECK GENERATED SQL
// ============================================

if (!sql || sql.length > 16000) {
  return stop('Empty or oversized query.');
}

if (/^select\s+'unsupported:\s*(?:[^']|'')+'\s+as\s+error$/i.test(sql)) {
  return stop('Requested data is unavailable.', true);
}

if (!/^(select|with)\b/i.test(sql)) {
  return stop('Expected SELECT or WITH.');
}

if (/;|--|\/\*|\*\/|\\|\x00/.test(sql)) {
  return stop('Use one statement without comments.');
}


// ============================================
// 3. RESTRICTED OPERATIONS
// ============================================

// Ignore keywords inside string literals.

const code = sql.replace(/'(?:[^']|'')*'/g, ' ? ').toLowerCase();

if (/[^a-z0-9_?(),.\s:+*%\/<>=!-]/.test(code)) {
  return stop('Unsupported syntax.');
}

if (/\bselect\s+(?:distinct\s+)?\*|\.\s*\*/.test(code)) {
  return stop('List columns explicitly.');
}

const blocked = new Set((
  'insert update delete drop alter create truncate grant revoke copy call execute ' +
  'do set reset vacuum merge into lock reindex recursive lateral only table values ' +
  'tablesample fetch offset information_schema current_user session_user current_role ' +
  'current_schema current_catalog system_user current_date current_timestamp now'
).split(' '));

const allowedCalls = new Set((
  'count sum avg min max round trunc abs ceil ceiling floor greatest least nullif coalesce ' +
  'btrim trim ltrim rtrim lower upper initcap replace substring length concat concat_ws ' +
  'date_trunc date_part extract to_char cast date make_date age numeric decimal ' +
  'row_number rank dense_rank lag lead first_value last_value percentile_cont percentile_disc ' +
  'as in exists filter over group where and or not on having by when then else select ' +
  'distinct case between union all from join'
).split(' '));


// ============================================
// 4. VALIDATE TABLES, FUNCTIONS AND CTEs
// ============================================

const tokens = code.match(/[a-z_]\w*|\d+(?:\.\d+)?|\S/g) || [];
const ctes = new Set();
const stack = [];
const inFrom = new Set();

let mainSelect = false;
let hasTable = false;
let hasLimit = false;

for (let i = 0; i < tokens.length; i++) {

  const t = tokens[i], prev = tokens[i - 1], next = tokens[i + 1];
  const depth = stack.length;

  if (blocked.has(t) || t.startsWith('pg_')) {
    return stop('Restricted SQL operation.');
  }

  // Check SQL functions and nested expressions.

  if (t === '(') {
    if (depth >= 32) return stop('Too many nested expressions.');

    if (/^[a-z_]/.test(prev) &&
        (!allowedCalls.has(prev) || tokens[i - 2] === '.')) {
      return stop('Unsupported function or expression.');
    }

    stack.push(prev);
    continue;
  }

  if (t === ')') {
    if (!depth) return stop('Unbalanced parentheses.');
    inFrom.delete(depth);
    stack.pop();
    continue;
  }

  // Identify CTEs.

  if (!depth && t === 'select') mainSelect = true;

  if (!depth && !mainSelect && (prev === 'with' || prev === ',') &&
      next === 'as' && tokens[i + 2] === '(' &&
      tokens[i + 3] === 'select') {

    if (tables.has(t) || ctes.has(t)) {
      return stop('Use a unique CTE name.');
    }

    ctes.add(t);
  }

  // Ignore FROM inside functions such as EXTRACT.

  if (t === 'from' &&
      ['extract', 'substring', 'trim'].includes(stack[depth - 1])) {
    continue;
  }

  // Check approved tables.

  if (t === 'from' || t === 'join') {

    if (tokens[i + 2] === '.' ||
        (!tables.has(next) && !ctes.has(next))) {
      return stop('Use approved tables or named CTEs only.');
    }

    if (prev === 'cross' && !ctes.has(next)) {
      return stop('CROSS JOIN requires a CTE.');
    }

    if (tables.has(next)) hasTable = true;
    inFrom.add(depth);
  }

  if (['where', 'group', 'order', 'having', 'union',
       'except', 'intersect', 'limit'].includes(t)) {
    inFrom.delete(depth);
  }

  if (t === ',' && inFrom.has(depth)) {
    return stop('Use explicit JOIN clauses.');
  }

  // Validate row limits.

  if (t === 'limit') {
    const endsQuery = depth
      ? tokens[i + 2] === ')'
      : i + 2 === tokens.length;

    if (!endsQuery || !/^\d+$/.test(next) ||
        +next < 1 || +next > MAX_ROWS) {
      return stop('LIMIT must be between 1 and ' + MAX_ROWS + '.');
    }

    if (!depth) hasLimit = true;
  }
}


// ============================================
// 5. RETURN VALIDATED SQL
// ============================================

if (stack.length || !mainSelect || !hasTable) {
  return stop('Incomplete or unsupported query.');
}

return [{
  json: {
    valid: true,
    unsupported: false,
    reason: '',
    sql: hasLimit ? sql : sql + '\nLIMIT ' + MAX_ROWS
  }
}];
