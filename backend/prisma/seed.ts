/**
 * Seeds an admin account and a handful of upcoming sample events.
 * Idempotent: running it twice does not create duplicates.
 */
import { EventCategory, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number, hour: number) => {
  const date = new Date(Date.now() + days * DAY);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
};

const sampleEvents: {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: Date;
  price: number;
  seatsAvailable: number;
}[] = [
  {
    code: 'ROCK-2027',
    name: 'Summer Rock Festival',
    venue: 'Wembley Stadium, London',
    category: 'CONCERT',
    dateTime: inDays(21, 18),
    price: 89.5,
    seatsAvailable: 500,
  },
  {
    code: 'JAZZ-NIGHT',
    name: 'Late Night Jazz',
    venue: 'Blue Note Club, Mumbai',
    category: 'CONCERT',
    dateTime: inDays(7, 20),
    price: 35,
    seatsAvailable: 80,
  },
  {
    code: 'DEVCONF-27',
    name: 'DevConf: Software Craftsmanship',
    venue: 'Convention Centre, Pune',
    category: 'CONFERENCE',
    dateTime: inDays(30, 9),
    price: 149.99,
    seatsAvailable: 300,
  },
  {
    code: 'TDD-WKSHOP',
    name: 'TDD Workshop',
    venue: 'Incubator Hall, Ahmedabad',
    category: 'CONFERENCE',
    dateTime: inDays(14, 10),
    price: 0,
    seatsAvailable: 40,
  },
  {
    code: 'CUP-FINAL',
    name: 'City Cup Final',
    venue: 'National Stadium',
    category: 'SPORTS',
    dateTime: inDays(45, 15),
    price: 120,
    seatsAvailable: 1000,
  },
  {
    code: 'HAMLET-27',
    name: 'Hamlet',
    venue: 'Royal Theatre',
    category: 'THEATRE',
    dateTime: inDays(10, 19),
    price: 55,
    seatsAvailable: 3,
  },
  {
    code: 'SOLD-OUT',
    name: 'Sold Out Comedy Night',
    venue: 'Laugh Factory',
    category: 'OTHER',
    dateTime: inDays(5, 21),
    price: 25,
    seatsAvailable: 0,
  },
];

async function main(): Promise<void> {
  const email = (process.env.ADMIN_EMAIL ?? 'admin@example.com').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? 'Admin12345';
  const name = process.env.ADMIN_NAME ?? 'Admin';

  await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN' },
    create: { email, name, role: 'ADMIN', passwordHash: await bcrypt.hash(password, 10) },
  });

  for (const event of sampleEvents) {
    await prisma.event.upsert({ where: { code: event.code }, update: {}, create: event });
  }

  console.log(`Seeded admin ${email} and ${sampleEvents.length} sample events.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
