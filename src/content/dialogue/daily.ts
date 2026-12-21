/** Generic everyday lines: greetings, idle chatter, time of day, seasons, farewells. OWNER: content agent. */
import type { LineTable } from './types';

export const DAILY_LINES: LineTable = {
  greeting: [
    'Oh, hi {player}! The breeze on {island} feels extra friendly today.',
    'Hey there, {player}! I was just thinking about you. Nice timing!',
    '{player}! Welcome back. The island missed your footsteps.',
    'Hello hello! Come to chat, or just strolling? Both are great.',
    'Hi {player}! I saved you a spot in the shade.',
    'Oh! {player}! You always show up right when I need a smile.'
  ],
  idle: [
    'I counted the clouds today. Seven! Or maybe one very long one.',
    'Did you know the tide comes back every single time? Very reliable.',
    'Sometimes I sit on the dock and listen to the water. Highly recommend.',
    'I tried to organize my pebbles by color, then by size. Now they are by mood.',
    'The flowers near the plaza bloomed overnight. Someone must be doing great things.',
    'I have been practicing my whistle. It mostly sounds like a teakettle.'
  ],
  morning: [
    'Good morning, {player}! Fresh day, fresh possibilities.',
    'Morning! The dew is sparkling like it heard good news.',
    'Up and about already? I am barely through my first cup.',
    'Rise and shine! Even one small thing today would be lovely.',
    'Good morning! The birds on {island} are singing your theme song.'
  ],
  afternoon: [
    'Good afternoon! Halfway through the day already. How are you holding up?',
    'Afternoon sun is the coziest sun. Perfect for a little break.',
    'Hi {player}! Snack time? It is always snack time somewhere.',
    'The shadows are getting long and lazy. Just like me.',
    'Afternoon check-in: you are doing better than you think.'
  ],
  evening: [
    'Good evening, {player}. The sky is putting on a show tonight.',
    'Evening already! Whatever you did today, it counts.',
    'The lanterns are flickering on. Time to wind down soon.',
    'I love evenings. The island gets all soft and golden.',
    'Hey {player}. Long day? Sit with me a while.'
  ],
  night: [
    'Oh, {player}! Still up? The stars are keeping you company.',
    'Shh, the island is sleeping. But I am happy to whisper-chat.',
    'Night owls unite! Just remember, rest is a task too.',
    'Look at all those stars. Each one is a tiny job well done.',
    'It is cozy-o-clock. Do not forget to get some sleep, okay?'
  ],
  spring: [
    'Spring is here! Everything is growing, including you.',
    'The blossoms are back! I sneezed three times out of joy.',
    'Spring cleaning season! Even one drawer counts.',
    'I planted seeds yesterday. Waiting is the hardest part.'
  ],
  summer: [
    'Summer days are long, so there is room for naps AND adventures.',
    'It is so warm! Remember to drink water, {player}.',
    'The sea is perfect for a dip today. Splash!',
    'Summer nights smell like warm sand and fireflies.'
  ],
  autumn: [
    'The leaves are turning! Crunchy walks are back.',
    'Autumn feels like a fresh notebook, does it not?',
    'I found the perfect sweater weather. It was right here all along.',
    'Pumpkins everywhere! The island is so cozy in autumn.'
  ],
  winter: [
    'Brr! Winter is here. Bundle up, {player}!',
    'Snow makes everything quiet and soft. I love it.',
    'Winter is for warm drinks and gentle goals.',
    'My nose is cold, but my heart is toasty.'
  ],
  farewell: [
    'See you soon, {player}! Take care of yourself.',
    'Bye for now! I will be right here.',
    'Off you go! Come back and tell me how it went.',
    'Catch you later! Do not forget to rest, too.',
    'Bye-bye! The island will be waiting.'
  ]
};
