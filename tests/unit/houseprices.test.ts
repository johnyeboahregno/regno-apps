import { describe, expect, it } from 'vitest';
import raw from '../../src/lib/houseprices/data.json';
import { filterMetros, filterSources, page, parseHousePrices, sortBy, type Source } from '../../src/lib/houseprices/houseprices.ts';

const data = parseHousePrices(raw);
const src = (over: Partial<Source> = {}): Source => ({ region: 'Europe', country: 'France', source: 'DVF', type: 'Bulk', coverage: '', licence: '', url: 'https://x.test', ...over });

describe('houseprices data', () => {
  it('has the US row, hundreds of metros and dozens of sources with https links', () => {
    expect(data.metros.find((m) => m.rank === 0)?.name).toBe('United States');
    expect(data.metros.length).toBeGreaterThan(500);
    expect(data.sources.length).toBeGreaterThan(30);
    expect(data.zhvi_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('refuses a bad type or a non-https link', () => {
    expect(() => parseHousePrices({ metros: [], sources: [src({ type: 'Free' as never })] })).toThrow('unknown type');
    expect(() => parseHousePrices({ metros: [], sources: [src({ url: 'javascript:alert(1)' })] })).toThrow('https');
    expect(() => parseHousePrices({})).toThrow('metros and sources');
  });
});

describe('houseprices helpers', () => {
  it('filterMetros leaves out the national row and matches state', () => {
    const rows = filterMetros(data.metros, ' tx ');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((m) => m.rank > 0 && m.state === 'TX')).toBe(true);
  });
  it('filterSources filters by region, type and text', () => {
    const s = [src(), src({ country: 'Japan', region: 'Asia-Pacific', type: 'Paid' })];
    expect(filterSources(s, '', 'Asia-Pacific').map((x) => x.country)).toEqual(['Japan']);
    expect(filterSources(s, '', '', 'Bulk').map((x) => x.country)).toEqual(['France']);
    expect(filterSources(s, 'japan')).toHaveLength(1);
  });
  it('sortBy puts missing values last either way', () => {
    const rows = [{ v: 2 }, { v: null }, { v: 1 }];
    expect(sortBy(rows, 'v', 1).map((r) => r.v)).toEqual([1, 2, null]);
    expect(sortBy(rows, 'v', -1).map((r) => r.v)).toEqual([2, 1, null]);
  });
  it('page clamps the index', () => {
    expect(page([1, 2, 3], 5, 2)).toEqual({ rows: [3], index: 1, pages: 2 });
    expect(page([], 0, 10)).toEqual({ rows: [], index: 0, pages: 1 });
  });
});
