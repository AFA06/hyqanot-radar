import { describe, expect, it } from 'vitest';
import { MockApiClient, type KeyValueStore } from './mockClient';
import { DEFAULT_CONFIG } from '../domain/scoring';

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

describe('MockApiClient', () => {
  it('decision persists across a new client (page refresh)', async () => {
    const store = memoryStore();
    const c1 = new MockApiClient(store);
    const [top] = await c1.getAlerts({ status: 'new' });
    const updated = await c1.postDecision(top.id, { decision: 'accepted', note: 'Проверить продажи', user: 'analyst' });
    expect(updated.status).toBe('accepted');
    expect(updated.note).toBe('Проверить продажи');
    expect(updated.decided_at).toBeTruthy();

    const c2 = new MockApiClient(store);
    const again = (await c2.getAlerts()).find((a) => a.id === top.id)!;
    expect(again.status).toBe('accepted');
    expect((await c2.getSummary()).open_alerts.high).toBe(0);
  });

  it('rejects invalid decisions and unknown alerts', async () => {
    const c = new MockApiClient(memoryStore());
    await expect(c.postDecision(9999, { decision: 'accepted', note: '', user: 'a' })).rejects.toThrow();
    await expect(
      c.postDecision(1, { decision: 'maybe' as never, note: '', user: 'a' }),
    ).rejects.toThrow();
  });

  it('reset restores the original dataset and clears decisions', async () => {
    const store = memoryStore();
    const c = new MockApiClient(store);
    const before = await c.getAlerts();
    c.applyScenario([{ route_id: 'TAS-MOW', airline_code: 'SU', flights_per_week: 14, min_fare_usd: 209, seats_per_flight: null }]);
    await c.postDecision(before.find((a) => a.route_id === 'TAS-IST')!.id, { decision: 'ignored', note: '', user: 'a' });
    expect((await c.getAlerts()).some((a) => a.route_id === 'TAS-MOW')).toBe(false);
    c.reset();
    expect(await c.getAlerts()).toEqual(before);
    expect(await new MockApiClient(store).getAlerts()).toEqual(before);
  });

  it('scenario changes recalculate the alert and re-open it', async () => {
    const c = new MockApiClient(memoryStore());
    const mow = (await c.getAlerts()).find((a) => a.route_id === 'TAS-MOW')!;
    await c.postDecision(mow.id, { decision: 'accepted', note: '', user: 'a' });
    c.applyScenario([{ route_id: 'TAS-MOW', airline_code: 'SU', flights_per_week: 28, min_fare_usd: 150, seats_per_flight: null }]);
    const after = (await c.getAlerts()).find((a) => a.route_id === 'TAS-MOW')!;
    expect(after.metrics.flights_after).toBe(28);
    expect(after.threat_score).toBeGreaterThan(mow.threat_score);
    expect(after.status).toBe('new');
  });

  it('rejects invalid scoring config and applies valid config', async () => {
    const c = new MockApiClient(memoryStore());
    expect(c.setConfig({ ...DEFAULT_CONFIG, mediumThreshold: 90 })).not.toEqual([]);
    expect(c.setConfig({ ...DEFAULT_CONFIG, highThreshold: 95 })).toEqual([]);
    const mow = (await c.getAlerts()).find((a) => a.route_id === 'TAS-MOW')!;
    expect(mow.severity).toBe('medium');
  });

  it('fallback advisor uses only stored facts and labels its mode', async () => {
    const c = new MockApiClient(memoryStore());
    const mow = (await c.getAlerts()).find((a) => a.route_id === 'TAS-MOW')!;
    const r = await c.ask({ question: 'Что делают конкуренты на Tashkent–Moscow?' });
    expect(r.mode).toBe('fallback');
    expect(r.facts_used).toContainEqual({ type: 'alert', id: mow.id });
    expect(r.answer).toContain(String(mow.metrics.flights_after));
    const brief = await c.ask({ question: `Сигнал #${mow.id}` });
    expect(brief.answer).toContain('ЧЕГО НЕ ХВАТАЕТ');
    expect(brief.answer).toContain(String(mow.threat_score));
    await expect(c.ask({ question: '   ' })).rejects.toThrow();
  });
});
