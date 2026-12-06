// Writes contract-shaped example responses to frontend/mock/*.json for the backend developer.
// Run: npm run mock:export   (skipped during normal `npm test`)
import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { MockApiClient } from './mockClient';
import { eventsCsv, weeklyCsv } from '../domain/csv';

it.runIf(process.env.EXPORT_MOCK === '1')('export mock responses', async () => {
  const c = new MockApiClient(null);
  const dir = new URL('../../mock/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const write = (name: string, data: unknown) => writeFileSync(new URL(name, dir), JSON.stringify(data, null, 2) + '\n');
  write('summary.json', await c.getSummary());
  write('routes.json', await c.getRoutes());
  write('route_TAS-MOW.json', await c.getRoute('TAS-MOW'));
  write('events.json', await c.getEvents());
  write('alerts.json', await c.getAlerts({ status: 'new' }));
  write('ask_TAS-MOW.json', await c.ask({ question: 'What are competitors doing on Tashkent–Moscow?' }));
  write('alert_brief_1.json', await c.ask({ question: 'Сигнал #1: объясни, что изменилось на TAS-MOW у SU, какие цифры это подтверждают, чего не хватает и что проверить аналитику.' }));
  const bench = new URL('../../benchmark/', import.meta.url);
  mkdirSync(bench, { recursive: true });
  writeFileSync(new URL('weekly_synthetic.csv', bench), weeklyCsv(c.baseDataset()));
  writeFileSync(new URL('events_synthetic.csv', bench), eventsCsv(c.baseDataset()));
});
