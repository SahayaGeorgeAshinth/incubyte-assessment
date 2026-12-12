import { testDb } from './db';

const DAY = 24 * 60 * 60 * 1000;
let counter = 0;

/** ISO timestamp `days` from now (negative for the past). */
export const daysFromNow = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

/** A valid create-event payload; override any field per test. */
export function eventPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  counter += 1;
  return {
    code: `EVT-${counter}`,
    name: `Test Event ${counter}`,
    venue: 'Main Hall',
    category: 'CONCERT',
    dateTime: daysFromNow(30),
    price: 49.99,
    seatsAvailable: 100,
    ...overrides,
  };
}

/**
 * Inserts an event straight into the database. Used for states the API forbids
 * creating, such as events that have already started.
 */
export async function insertEvent(
  overrides: Partial<{
    code: string;
    name: string;
    venue: string;
    category: 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE' | 'OTHER';
    dateTime: Date;
    price: number;
    seatsAvailable: number;
  }> = {},
) {
  counter += 1;
  return testDb.event.create({
    data: {
      code: `DB-${counter}`,
      name: `Db Event ${counter}`,
      venue: 'Arena',
      category: 'SPORTS',
      dateTime: new Date(Date.now() + 10 * DAY),
      price: 20,
      seatsAvailable: 50,
      ...overrides,
    },
  });
}
