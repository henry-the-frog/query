// query.js — In-memory query engine with SQL-like operations
//
// Fluent API for querying arrays of objects:
// from(data).select('name','age').where(r => r.age > 18).orderBy('name').limit(10).run()

export class Query {
  constructor(data) {
    this._data = data;
    this._select = null;
    this._where = [];
    this._orderBy = [];
    this._groupBy = null;
    this._having = null;
    this._limit = null;
    this._offset = 0;
    this._joins = [];
    this._distinct = false;
    this._aggregates = {};
  }

  select(...fields) {
    this._select = fields;
    return this;
  }

  where(predicate) {
    if (typeof predicate === 'function') {
      this._where.push(predicate);
    } else if (typeof predicate === 'object') {
      // Object shorthand: { age: 25, name: 'Henry' }
      this._where.push(row => Object.entries(predicate).every(([k, v]) => row[k] === v));
    }
    return this;
  }

  orderBy(field, direction = 'asc') {
    this._orderBy.push({ field, direction });
    return this;
  }

  groupBy(...fields) {
    this._groupBy = fields;
    return this;
  }

  having(predicate) {
    this._having = predicate;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  offset(n) {
    this._offset = n;
    return this;
  }

  distinct() {
    this._distinct = true;
    return this;
  }

  join(rightData, on) {
    this._joins.push({ data: rightData, on, type: 'inner' });
    return this;
  }

  leftJoin(rightData, on) {
    this._joins.push({ data: rightData, on, type: 'left' });
    return this;
  }

  count(alias = 'count') { this._aggregates[alias] = { fn: 'count' }; return this; }
  sum(field, alias) { this._aggregates[alias || `sum_${field}`] = { fn: 'sum', field }; return this; }
  avg(field, alias) { this._aggregates[alias || `avg_${field}`] = { fn: 'avg', field }; return this; }
  min(field, alias) { this._aggregates[alias || `min_${field}`] = { fn: 'min', field }; return this; }
  max(field, alias) { this._aggregates[alias || `max_${field}`] = { fn: 'max', field }; return this; }

  run() {
    let result = [...this._data];

    // Joins
    for (const join of this._joins) {
      const joined = [];
      for (const left of result) {
        let matched = false;
        for (const right of join.data) {
          if (join.on(left, right)) {
            joined.push({ ...left, ...right });
            matched = true;
          }
        }
        if (!matched && join.type === 'left') {
          joined.push({ ...left });
        }
      }
      result = joined;
    }

    // Where
    for (const pred of this._where) {
      result = result.filter(pred);
    }

    // Group By + Aggregates
    if (this._groupBy) {
      const groups = new Map();
      for (const row of result) {
        const key = this._groupBy.map(f => row[f]).join('|');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }

      result = [...groups.entries()].map(([key, rows]) => {
        const group = {};
        for (const f of this._groupBy) group[f] = rows[0][f];

        for (const [alias, agg] of Object.entries(this._aggregates)) {
          switch (agg.fn) {
            case 'count': group[alias] = rows.length; break;
            case 'sum': group[alias] = rows.reduce((s, r) => s + (r[agg.field] || 0), 0); break;
            case 'avg': group[alias] = rows.reduce((s, r) => s + (r[agg.field] || 0), 0) / rows.length; break;
            case 'min': group[alias] = Math.min(...rows.map(r => r[agg.field])); break;
            case 'max': group[alias] = Math.max(...rows.map(r => r[agg.field])); break;
          }
        }

        return group;
      });

      // Having
      if (this._having) {
        result = result.filter(this._having);
      }
    }

    // Order By
    if (this._orderBy.length > 0) {
      result.sort((a, b) => {
        for (const { field, direction } of this._orderBy) {
          const va = a[field], vb = b[field];
          if (va < vb) return direction === 'asc' ? -1 : 1;
          if (va > vb) return direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }

    // Distinct
    if (this._distinct) {
      const seen = new Set();
      result = result.filter(row => {
        const key = JSON.stringify(this._select ? pick(row, this._select) : row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    // Offset + Limit
    if (this._offset > 0) result = result.slice(this._offset);
    if (this._limit !== null) result = result.slice(0, this._limit);

    // Select (projection)
    if (this._select) {
      result = result.map(row => pick(row, this._select));
    }

    return result;
  }

  // Convenience: get first result
  first() {
    return this.limit(1).run()[0] || null;
  }
}

function pick(obj, fields) {
  const result = {};
  for (const f of fields) result[f] = obj[f];
  return result;
}

// Entry point
export function from(data) {
  return new Query(data);
}
