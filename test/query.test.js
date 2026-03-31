import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { from } from '../src/index.js';

const users = [
  { name: 'Alice', age: 30, dept: 'eng' },
  { name: 'Bob', age: 25, dept: 'eng' },
  { name: 'Charlie', age: 35, dept: 'sales' },
  { name: 'Diana', age: 28, dept: 'sales' },
  { name: 'Eve', age: 22, dept: 'eng' },
];

describe('SELECT', () => {
  it('should select specific fields', () => {
    const result = from(users).select('name').run();
    assert.deepEqual(result[0], { name: 'Alice' });
    assert.equal(Object.keys(result[0]).length, 1);
  });
  it('should select multiple fields', () => {
    const result = from(users).select('name', 'age').run();
    assert.deepEqual(result[0], { name: 'Alice', age: 30 });
  });
});

describe('WHERE', () => {
  it('should filter with function', () => {
    const result = from(users).where(u => u.age > 28).run();
    assert.equal(result.length, 2);
    assert.ok(result.every(u => u.age > 28));
  });
  it('should filter with object', () => {
    const result = from(users).where({ dept: 'eng' }).run();
    assert.equal(result.length, 3);
  });
  it('should chain where clauses', () => {
    const result = from(users).where({ dept: 'eng' }).where(u => u.age > 24).run();
    assert.equal(result.length, 2);
  });
});

describe('ORDER BY', () => {
  it('should sort ascending', () => {
    const result = from(users).orderBy('age').run();
    assert.equal(result[0].name, 'Eve');
    assert.equal(result[4].name, 'Charlie');
  });
  it('should sort descending', () => {
    const result = from(users).orderBy('age', 'desc').run();
    assert.equal(result[0].name, 'Charlie');
  });
  it('should sort by multiple fields', () => {
    const result = from(users).orderBy('dept').orderBy('age').run();
    assert.equal(result[0].dept, 'eng');
  });
});

describe('LIMIT/OFFSET', () => {
  it('should limit results', () => {
    assert.equal(from(users).limit(2).run().length, 2);
  });
  it('should offset results', () => {
    const result = from(users).offset(2).limit(2).run();
    assert.equal(result[0].name, 'Charlie');
    assert.equal(result.length, 2);
  });
});

describe('DISTINCT', () => {
  it('should remove duplicates', () => {
    const data = [{ x: 1 }, { x: 2 }, { x: 1 }, { x: 3 }];
    const result = from(data).select('x').distinct().run();
    assert.equal(result.length, 3);
  });
});

describe('GROUP BY', () => {
  it('should group by field', () => {
    const result = from(users).groupBy('dept').count('count').run();
    assert.equal(result.length, 2);
    const eng = result.find(r => r.dept === 'eng');
    assert.equal(eng.count, 3);
  });
  it('should compute sum', () => {
    const result = from(users).groupBy('dept').sum('age', 'totalAge').run();
    const eng = result.find(r => r.dept === 'eng');
    assert.equal(eng.totalAge, 77); // 30+25+22
  });
  it('should compute avg', () => {
    const result = from(users).groupBy('dept').avg('age', 'avgAge').run();
    const sales = result.find(r => r.dept === 'sales');
    assert.equal(sales.avgAge, 31.5);
  });
  it('should support having', () => {
    const result = from(users).groupBy('dept').count('count').having(g => g.count > 2).run();
    assert.equal(result.length, 1);
    assert.equal(result[0].dept, 'eng');
  });
});

describe('JOIN', () => {
  it('should inner join', () => {
    const orders = [
      { userId: 'Alice', product: 'Book' },
      { userId: 'Bob', product: 'Pen' },
      { userId: 'Unknown', product: 'Eraser' },
    ];
    const result = from(users).join(orders, (u, o) => u.name === o.userId).run();
    assert.equal(result.length, 2);
    assert.ok(result[0].product);
  });
  it('should left join', () => {
    const orders = [{ userId: 'Alice', product: 'Book' }];
    const result = from(users).leftJoin(orders, (u, o) => u.name === o.userId).run();
    assert.equal(result.length, 5); // All users
    assert.equal(result[0].product, 'Book');
    assert.equal(result[1].product, undefined);
  });
});

describe('first()', () => {
  it('should return first match', () => {
    const result = from(users).where(u => u.dept === 'sales').first();
    assert.equal(result.name, 'Charlie');
  });
  it('should return null for no match', () => {
    assert.equal(from(users).where(u => u.age > 100).first(), null);
  });
});

describe('Complex queries', () => {
  it('should combine operations', () => {
    const result = from(users)
      .where(u => u.age >= 25)
      .select('name', 'age')
      .orderBy('age', 'desc')
      .limit(3)
      .run();
    assert.equal(result.length, 3);
    assert.equal(result[0].name, 'Charlie');
    assert.ok(!result[0].dept); // Not selected
  });
});
