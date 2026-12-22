import { describe, expect, it } from 'vitest';
import { parseDuePhrase } from './parseDue';

/** Monday 21 Dec 2026, 10:00 local. */
const NOW = new Date(2026, 11, 21, 10, 0).getTime();
const p = (s: string) => parseDuePhrase(s, NOW);

describe('parseDuePhrase: positives', () => {
  const cases: [string, string, string, string | null][] = [
    // input, title, dueDate, dueTime
    ['Call dentist tomorrow 3pm', 'Call dentist', '2026-12-22', '15:00'],
    ['Call dentist tomorrow', 'Call dentist', '2026-12-22', null],
    ['Call dentist today', 'Call dentist', '2026-12-21', null],
    ['Movie tonight', 'Movie', '2026-12-21', null],
    ['Movie tonight 8pm', 'Movie', '2026-12-21', '20:00'],
    ['Water plants tmrw', 'Water plants', '2026-12-22', null],
    ['Call mom Friday', 'Call mom', '2026-12-25', null],
    ['Call mom friday', 'Call mom', '2026-12-25', null],
    ['Call mom on Friday', 'Call mom', '2026-12-25', null],
    ['Call mom by Friday', 'Call mom', '2026-12-25', null],
    ['Prep slides for Friday', 'Prep slides', '2026-12-25', null],
    ['Gym Monday', 'Gym', '2026-12-28', null],
    ['Gym next Monday', 'Gym', '2026-12-28', null],
    ['Gym this Sat', 'Gym', '2026-12-26', null],
    ['Gym on fri', 'Gym', '2026-12-25', null],
    ['Gym fri 6pm', 'Gym', '2026-12-25', '18:00'],
    ['Plan trip next week', 'Plan trip', '2026-12-28', null],
    ['Renew passport in 3 days', 'Renew passport', '2026-12-24', null],
    ['Renew passport in 2 weeks', 'Renew passport', '2027-01-04', null],
    ['Renew passport in a week', 'Renew passport', '2026-12-28', null],
    ['Renew passport in 1 day', 'Renew passport', '2026-12-22', null],
    ['Pay rent on the 14th', 'Pay rent', '2027-01-14', null],
    ['Pay rent on the 21st', 'Pay rent', '2026-12-21', null],
    ['Pay rent on the 31st', 'Pay rent', '2026-12-31', null],
    ['Pay rent by the 1st', 'Pay rent', '2027-01-01', null],
    ['Pay rent on 14th', 'Pay rent', '2027-01-14', null],
    ['Pay rent due the 3rd', 'Pay rent', '2027-01-03', null],
    ['Dentist Jan 5', 'Dentist', '2027-01-05', null],
    ['Dentist January 5th', 'Dentist', '2027-01-05', null],
    ['Dentist 5 Jan', 'Dentist', '2027-01-05', null],
    ['Dentist 5th January', 'Dentist', '2027-01-05', null],
    ['Dentist Dec 25', 'Dentist', '2026-12-25', null],
    ['Dentist Dec 21', 'Dentist', '2026-12-21', null],
    ['Dentist Dec 20', 'Dentist', '2027-12-20', null],
    ['Dentist Jan 5, 2028', 'Dentist', '2028-01-05', null],
    ['Dentist Jan 5 at 9am', 'Dentist', '2027-01-05', '09:00'],
    ['Buy flowers May 5', 'Buy flowers', '2027-05-05', null],
    ['Leap party Feb 29', 'Leap party', '2028-02-29', null],
    ['Ship it 2027-03-01', 'Ship it', '2027-03-01', null],
    ['Call dentist 3pm', 'Call dentist', '2026-12-21', '15:00'],
    ['Call dentist 9am', 'Call dentist', '2026-12-22', '09:00'],
    ['Call dentist 3:30pm', 'Call dentist', '2026-12-21', '15:30'],
    ['Call dentist 3:30 pm', 'Call dentist', '2026-12-21', '15:30'],
    ['Call dentist 3 PM', 'Call dentist', '2026-12-21', '15:00'],
    ['Call dentist 12am', 'Call dentist', '2026-12-22', '00:00'],
    ['Call dentist 12pm', 'Call dentist', '2026-12-21', '12:00'],
    ['Call dentist 15:00', 'Call dentist', '2026-12-21', '15:00'],
    ['Call dentist 09:30', 'Call dentist', '2026-12-22', '09:30'],
    ['Call dentist at 10:30', 'Call dentist', '2026-12-21', '10:30'],
    ['Call dentist at 3pm', 'Call dentist', '2026-12-21', '15:00'],
    ['Lunch at noon', 'Lunch', '2026-12-21', '12:00'],
    ['Lunch tomorrow noon', 'Lunch', '2026-12-22', '12:00'],
    ['Lunch tomorrow at noon', 'Lunch', '2026-12-22', '12:00'],
    ['Launch at midnight', 'Launch', '2026-12-22', '00:00'],
    ['Standup tomorrow 9:30', 'Standup', '2026-12-22', '09:30'],
    ['Standup Friday 15:00', 'Standup', '2026-12-25', '15:00'],
    ['Standup 3pm tomorrow', 'Standup', '2026-12-22', '15:00'],
    ['Standup 3pm on Friday', 'Standup', '2026-12-25', '15:00'],
    ['Standup 3pm on the 14th', 'Standup', '2027-01-14', '15:00'],
    ['Standup on the 14th at noon', 'Standup', '2027-01-14', '12:00'],
    ['Dentist @ 3pm', 'Dentist', '2026-12-21', '15:00'],
    ['Dentist due tomorrow', 'Dentist', '2026-12-22', null],
    ['Dentist due by Friday', 'Dentist', '2026-12-25', null],
    ['Dentist - tomorrow 3pm', 'Dentist', '2026-12-22', '15:00'],
    ['Dentist, tomorrow', 'Dentist', '2026-12-22', null],
    ['Call dentist tomorrow.', 'Call dentist', '2026-12-22', null],
    ['Follow-up call tomorrow', 'Follow-up call', '2026-12-22', null],
    ['  Call   dentist   TOMORROW  ', 'Call dentist', '2026-12-22', null],
    // leading
    ['Tomorrow call dentist', 'call dentist', '2026-12-22', null],
    ['Tomorrow 3pm call dentist', 'call dentist', '2026-12-22', '15:00'],
    ['Today: tidy desk', 'tidy desk', '2026-12-21', null],
    ['Friday: dentist', 'dentist', '2026-12-25', null],
    ['Friday - dentist', 'dentist', '2026-12-25', null],
    ['Friday 3pm dentist', 'dentist', '2026-12-25', '15:00'],
    ['On Friday call mom', 'call mom', '2026-12-25', null],
    ['Jan 5 dentist', 'dentist', '2027-01-05', null],
    ['In 3 days renew passport', 'renew passport', '2026-12-24', null],
    ['Next week plan trip', 'plan trip', '2026-12-28', null],
    ['3pm call dentist', 'call dentist', '2026-12-21', '15:00'],
    ['On the 14th pay rent', 'pay rent', '2027-01-14', null],
    // parts of the day
    ['Call dentist tomorrow morning', 'Call dentist', '2026-12-22', '09:00'],
    ['Call dentist tomorrow afternoon', 'Call dentist', '2026-12-22', '14:00'],
    ['Movie Friday evening', 'Movie', '2026-12-25', '18:00'],
    ['Movie on Friday evening', 'Movie', '2026-12-25', '18:00'],
    ['Movie Saturday night', 'Movie', '2026-12-26', '20:00'],
    ['Gym fri morning', 'Gym', '2026-12-25', '09:00'],
    ['Gym next Monday morning', 'Gym', '2026-12-28', '09:00'],
    ['Water plants this evening', 'Water plants', '2026-12-21', '18:00'],
    ['Water plants this morning', 'Water plants', '2026-12-21', '09:00'],
    ['Call mom tomorrow in the evening', 'Call mom', '2026-12-22', '18:00'],
    ['Dentist Jan 5 afternoon', 'Dentist', '2027-01-05', '14:00'],
    ['Dinner Friday evening at 7:30', 'Dinner', '2026-12-25', '19:30'],
    ['Dinner Friday evening 7pm', 'Dinner', '2026-12-25', '19:00'],
    ['Run tomorrow morning at 6:30', 'Run', '2026-12-22', '06:30'],
    ['Run tomorrow evening 8 am', 'Run', '2026-12-22', '08:00'],
    ['Tomorrow morning call dentist', 'call dentist', '2026-12-22', '09:00'],
    ['Tomorrow night: party', 'party', '2026-12-22', '20:00'],
    ['Friday evening - dinner with Sam', 'dinner with Sam', '2026-12-25', '18:00'],
    // a bare H:MM as the last word, right after a plain word
    ['Standup 10:30', 'Standup', '2026-12-21', '10:30'],
    ['Team standup 9:15', 'Team standup', '2026-12-22', '09:15'],
    ['Lunch with Ana 12:00', 'Lunch with Ana', '2026-12-21', '12:00']
  ];
  it.each(cases)('%s', (input, title, dueDate, dueTime) => {
    const r = p(input);
    expect(r).not.toBeNull();
    expect({ title: r?.title, dueDate: r?.dueDate, dueTime: r?.dueTime }).toEqual({ title, dueDate, dueTime });
  });

  it('reports the phrase as typed', () => {
    expect(p('Call dentist Tomorrow 3pm')?.phrase).toBe('Tomorrow 3pm');
    expect(p('Friday: dentist')?.phrase).toBe('Friday');
    expect(p('Pay rent on the 14th.')?.phrase).toBe('on the 14th');
  });

  it('a weekday named today means next week', () => {
    expect(p('Gym Monday')?.dueDate).toBe('2026-12-28');
  });

  it('a time alone rolls to tomorrow only once it has passed', () => {
    const at = (h: number, m = 0) => parseDuePhrase('Call 3pm', new Date(2026, 11, 21, h, m).getTime())?.dueDate;
    expect(at(14, 59)).toBe('2026-12-21');
    expect(at(15, 0)).toBe('2026-12-22');
    expect(at(23)).toBe('2026-12-22');
  });

  it('an explicit day keeps a passed time on that day', () => {
    expect(parseDuePhrase('Call today 9am', NOW)).toMatchObject({ dueDate: '2026-12-21', dueTime: '09:00' });
  });

  it('skips months that are too short for "on the 31st"', () => {
    const feb1 = new Date(2027, 1, 1, 10).getTime();
    expect(parseDuePhrase('Pay on the 31st', feb1)?.dueDate).toBe('2027-03-31');
    expect(parseDuePhrase('Pay on the 30th', feb1)?.dueDate).toBe('2027-03-30');
  });
});

describe('parseDuePhrase: negatives (titles are left alone)', () => {
  const cases = [
    'Read Friday Night Lights',
    'Friday Night Lights tickets',
    'Buy May flowers',
    'Buy flowers in May',
    'March for science',
    'Ask April about the trip',
    'Meet June',
    'Watch High Noon',
    'Lunch noon',
    'Sit in the sun',
    'Buy sat nav',
    'Wed planning',
    'Read John 3:16',
    'Read Romans 12:21',
    'Read Luke 15:11',
    'Meet Sam at 3',
    'Table for 5',
    'Watch Apollo 13',
    'Run 5k',
    'Buy 3 apples',
    'Call 911',
    'Black Friday',
    'Shop Black Friday',
    'Plan Taco Tuesday',
    'Gym every Monday',
    'Report from last Friday',
    'Watch Edge of Tomorrow',
    'Watch The Day After Tomorrow',
    'Tomorrow Never Dies',
    'Tomorrow night party',
    'Today show recap',
    'Saturday Night Live',
    'Sunday roast shopping',
    'Monday',
    'tomorrow',
    '3pm',
    'tomorrow 3pm',
    'on Friday',
    'Celebrate the 4th',
    'Watch Born on the Fourth',
    'Top 14th place',
    'Pay rent on the 32nd',
    'Dentist Feb 30',
    'Dentist Jan 5 1999',
    'Ship 2020-01-01',
    'Email p.m. digest',
    'Call at Friday',
    'Call on 3pm',
    'Buy 25:00 tickets',
    'Order 13pm special',
    'Learn the May 68 history book',
    'Review in 0 days',
    'Wait in 3 lines',
    'Next week',
    'Read chapter 5',
    'Fix bug #1234',
    'Version 10:3',
    'Go to the 5th Avenue store',
    'Dinner with the Mays',
    'Weekend plans',
    // parts of the day inside names
    'Good morning',
    'Write morning pages',
    'Black Friday morning',
    'Yoga every Friday evening',
    'Friday night dinner',
    'Sunday morning run',
    'This morning pages',
    'Tomorrow morning',
    'Friday evening',
    'Plan the evening',
    'Watch the night sky',
    // bare H:MM that is not (clearly) a time
    'Read John 10:30',
    'Study Romans 8:15',
    'Memorize Psalm 9:00',
    'Read the Gita 9:15',
    'Mix paint ratio 10:15',
    'Version 10:30',
    'Run a mile 8:30',
    'Dinner 8:00',
    'Pick up Sam 3:30',
    'Meet Sam 15:11',
    'Bus 42 10:30',
    'Standup 10:37',
    'Standup 10:30 room B',
    'Friday standup 10:30',
    'Wait until 10:30',
    '10:30',
    'Decide: today or never',
    ''
  ];
  it.each(cases)('%s', (input) => {
    expect(p(input)).toBeNull();
  });
});
