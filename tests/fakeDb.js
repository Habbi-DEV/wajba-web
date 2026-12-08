/** Minimal in-memory stand-in for the Supabase query builder (just what api/_livreurOps.js uses). */
export function makeDb(seed = {}, opts = {}) {
  const tables = {};
  const unique = opts.unique || {}; // { table: [col, ...] }
  let seq = 1000;
  for (const [t, rows] of Object.entries(seed)) tables[t] = rows.map((r) => ({ ...r }));
  const log = [];
  const fails = opts.fails || []; // [{ table, op, times?, error }]

  const failFor = (table, op) => {
    const f = fails.find((x) => x.table === table && x.op === op && (x.times === undefined || x.times > 0));
    if (!f) return null;
    if (f.times !== undefined) f.times -= 1;
    return f.error || { message: `${table}.${op} failed` };
  };

  function from(table) {
    tables[table] ||= [];
    const q = { table, op: 'select', filters: [], patch: null, rows: null, cols: null, wantRows: false, single: null };
    const b = {
      select(cols) { if (q.op === 'select') q.cols = cols; else q.wantRows = true; return b; },
      insert(rows) { q.op = 'insert'; q.rows = Array.isArray(rows) ? rows : [rows]; return b; },
      update(patch) { q.op = 'update'; q.patch = patch; return b; },
      delete() { q.op = 'delete'; return b; },
      upsert(row) { q.op = 'upsert'; q.rows = [row]; return b; },
      limit() { return b; },
      order() { return b; },
      gte() { return b; },
      eq(c, v) { q.filters.push((r) => r[c] === v); return b; },
      in(c, vs) { q.filters.push((r) => vs.includes(r[c])); return b; },
      single() { q.single = 'single'; return b; },
      maybeSingle() { q.single = 'maybe'; return b; },
      then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject); },
    };
    const match = () => tables[table].filter((r) => q.filters.every((f) => f(r)));
    function shape(rows) {
      if (q.single === 'single') return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { message: 'no rows', code: 'PGRST116' } };
      if (q.single === 'maybe') return { data: rows[0] ?? null, error: null };
      return { data: rows, error: null };
    }
    function run() {
      log.push({ table, op: q.op });
      const forced = failFor(table, q.op);
      if (forced) return { data: null, error: forced };
      if (q.op === 'select') return shape(match().map((r) => ({ ...r })));
      if (q.op === 'insert') {
        for (const r of q.rows) {
          for (const col of unique[table] || []) {
            if (tables[table].some((x) => x[col] === r[col])) return { data: null, error: { code: '23505', message: `duplicate ${col}` } };
          }
        }
        const added = q.rows.map((r) => ({ id: ++seq, ...r }));
        tables[table].push(...added);
        return shape(q.wantRows || q.single ? added.map((r) => ({ ...r })) : []);
      }
      if (q.op === 'upsert') {
        const key = table === 'driver_locations' ? 'order_id' : 'id';
        const row = q.rows[0];
        const hit = tables[table].find((r) => r[key] === row[key]);
        if (hit) Object.assign(hit, row); else tables[table].push({ ...row });
        return shape([]);
      }
      if (q.op === 'update') {
        const hit = match();
        hit.forEach((r) => Object.assign(r, q.patch));
        return shape(q.wantRows || q.single ? hit.map((r) => ({ ...r })) : []);
      }
      if (q.op === 'delete') {
        const hit = match();
        tables[table] = tables[table].filter((r) => !hit.includes(r));
        return shape(q.wantRows ? hit.map((r) => ({ ...r })) : []);
      }
    }
    return b;
  }
  return { from, tables, log };
}
