/** Generic lines for quests, gifts, visits, birthdays, outfits and landmarks. OWNER: content agent. */
import type { LineTable } from './types';

export const SOCIAL_LINES: LineTable = {
  questOffer: [
    'Psst, {player}! I have a little challenge going for you today.',
    'I had an idea! A bonus quest for today. No pressure at all!',
    'I am cheering for something today. It is mostly about doing your own stuff, ha!',
    'Ooh, I have a quest! It comes with a treat at the end.',
    'I thought up a mini challenge! It counts by itself, so only if it sounds fun to you.'
  ],
  questProgress: [
    'Only {count} to go! You are getting so close.',
    'Ooh, progress! Just {count} more and we are there.',
    'How is our quest going? {count} more! Take your time.',
    'You are doing great on our quest. {count} left!',
    'Only {count} more for our quest! But there is no rush at all.'
  ],
  questComplete: [
    'You did it! Quest complete! Here is a little thank-you.',
    'Hooray! I knew you could do it. This is for you!',
    'Quest done! You make my day, {player}.',
    'Ta-da! You finished the quest. Let us celebrate!'
  ],
  gift: [
    'I made you something! Well, found it. Here: a {item}!',
    'Surprise! A {item}, just because you are you.',
    'I saw this {item} and thought of you right away.',
    'Here, take this {item}! Friends share nice things.',
    'A {item} for my favorite neighbor! Do not tell the others. Okay, tell them.'
  ],
  welcomeNew: [
    'Welcome to {island}, {player}! I just know you will love it here.',
    'Oh, a new face! Hi! I hope we will be great friends.',
    'You made it! Let me show you around sometime.',
    'Welcome, welcome! The island has been waiting for someone like you.',
    'Hi there! {island} just got a little brighter with you here.'
  ],
  comeback: [
    '{player}! It is so good to see you! No catching up needed, just hi!',
    'You are back! The island kept your spot warm.',
    'Hey, welcome back! Whatever you were up to, I hope it was nice.',
    'Look who it is! Want to start fresh with one small thing?',
    '{player}! I was hoping you would drop by. Every visit is a good visit.'
  ],
  birthday: [
    'Happy birthday to me! Thank you for visiting on my special day, {player}!',
    'It is my birthday! Having you here is the best present.',
    'Birthday cake for breakfast! It is allowed today. Want a slice?',
    'Another year older and still having fun. Thanks for celebrating with me!',
    'Is that a party hat I see? No? Well, it is my birthday, so pretend with me!'
  ],
  outfitCompliment: [
    'Ooh, {player}, that outfit is adorable!',
    'Love the look! Very you.',
    'Wow, did you dress up? You look fantastic!',
    'That outfit is giving "productive and fabulous".',
    'Is that new? It suits you perfectly, {player}.',
    'The colors you picked today are so cheerful!'
  ],
  landmark: [
    'Every time I walk past your landmark, I smile.',
    'That landmark reminds me you can do big things.',
    'Visitors keep asking who built that landmark. I tell them: {player}!',
    'Your landmark looks extra shiny today. I think it is proud of you.',
    'I like to sit by your landmark and think about what we might build next.'
  ],
  home: [
    'Your new {stage} looks wonderful, {player}! Every task you finish builds a little more.',
    'I heard hammering! A {stage} already? Your home is really taking shape.',
    'A {stage}! You built that with your own to-do list. How cozy is that?',
    'Ooh, the {stage} is up! I cannot wait to come and visit.',
    'Look at that {stage}, {player}. Slow and steady makes a home.',
    'We all peeked at your {stage} this morning. The whole island is rooting for you!'
  ]
};
