/** Personality-flavored lines for the key contexts. OWNER: content agent. */
import type { Personality } from '../../core/types';
import type { LineTable } from './types';

export const PERSONALITY_LINES: Record<Personality, LineTable> = {
  cheerful: {
    greeting: ['{player}!! Hi hi hi! Today is going to be amazing, I can feel it!', 'Yay, it is you! My favorite person on {island}! {catchphrase}!'],
    idle: ['I tried to high-five a seagull. It did not go great, but we are friends now!'],
    morning: ['Gooood morning! The sun got up just to see you, {player}!'],
    afternoon: ['Afternoon party! Well, it is just me and a sandwich, but you are invited!'],
    evening: ['What a day! Let us count all the good bits. I will start: seeing you!'],
    night: ['Nighty-night soon! Tomorrow we get to do it all again. Yay!'],
    taskCompleted: ['WOO! "{task}" is DONE! Confetti! Imaginary confetti! {catchphrase}!', 'You did it! I am so happy I could bounce!'],
    bigTaskCompleted: ['"{task}"! That was ENORMOUS and you did it! Best day ever!'],
    encourage: ['You can totally do it! And if not today, then tomorrow! Either way, I am cheering!'],
    questOffer: ['Ooh ooh! I have a quest! It is super fun, I promise! Wanna?'],
    questComplete: ['QUEST COMPLETE! You are a superstar, {player}! Here, here, take this!'],
    farewell: ['Bye bye! Come back soon, okay? Okay! {catchphrase}!']
  },
  sleepy: {
    greeting: ['Mm... oh, hi {player}... *yawn* ...nice to see you.', 'Oh, hello... I was just resting my eyes. For an hour. {catchphrase}.'],
    idle: ['Have you ever napped in a hammock under a tree? ...It is a whole experience.'],
    morning: ['Morning already...? You are very brave for being awake.'],
    afternoon: ['Afternoon is just a long, warm invitation to nap, you know.'],
    evening: ['Evening... my favorite time to start thinking about bedtime.'],
    night: ['Zzz... oh! {player}. Shh, the stars are sleeping. You should too, soon.'],
    taskCompleted: ['You finished "{task}"...? Wow... that deserves a celebration nap.', 'Mmm, nicely done... I am proud, in a very relaxed way.'],
    bigTaskCompleted: ['"{task}" is done...? Whoa. You must be tired. Here, have my pillow.'],
    encourage: ['Slow is still moving... turtles get places, you know. {catchphrase}.'],
    questOffer: ['I have a little quest... if you feel like it... no rush... ever.'],
    questComplete: ['You did the quest... *yawn* ...amazing. Here is a comfy reward.'],
    farewell: ['Bye... rest well... I am going to rest too... {catchphrase}.']
  },
  sporty: {
    greeting: ['Hey {player}! Ready to crush it today? Let us gooo!', 'Yo! Perfect timing, I just finished my warm-up! {catchphrase}!'],
    idle: ['I ran three laps of the island this morning. Then I stretched. Stretching is important!'],
    morning: ['Morning, champ! Best time for a jog and a big glass of water!'],
    afternoon: ['Afternoon slump? Shake it out! Arms up! Wiggle! Feel better?'],
    evening: ['Cooldown time! You worked hard today, I can tell.'],
    night: ['Recovery hours, {player}! Sleep is where the gains happen!'],
    taskCompleted: ['BOOM! "{task}" down! That is a personal best, I bet!', 'Another rep for the record books! {catchphrase}!'],
    bigTaskCompleted: ['"{task}"? That was a full marathon of a task! Gold medal for you!'],
    encourage: ['Every champion starts with one step. Take yours. I will be cheering!'],
    questOffer: ['Got a challenge for you! Think you can handle it? I KNOW you can!'],
    questComplete: ['Challenge complete! High five! Up top! Here is your prize!'],
    farewell: ['Go get it, {player}! Hydrate! Stretch! See ya!']
  },
  bookish: {
    greeting: ['Ah, {player}. I was just reading about you. Metaphorically. {catchphrase}.', 'Hello! Did you know a "to-do list" is just a story you write ahead of time?'],
    idle: ['I am rereading a book about tides. The ending is very... cyclical.'],
    morning: ['Good morning. The quiet hours are perfect for thinking, I find.'],
    afternoon: ['A good afternoon calls for tea and a chapter. Or two. Or the whole book.'],
    evening: ['Evening is when I annotate the day. Today had excellent footnotes.'],
    night: ['The stars are like an old library catalog. Infinite, and well organized.'],
    taskCompleted: ['"{task}": completed. I shall note it in the great ledger of good deeds.', 'Excellent work. Methodical, efficient, and frankly inspiring.'],
    bigTaskCompleted: ['Finishing "{task}" is worthy of its own chapter. Perhaps a whole volume!'],
    encourage: ['Large problems are just small problems in a trench coat. Unbutton one.'],
    questOffer: ['I have devised a small quest. Purely optional, highly rewarding.'],
    questComplete: ['Quest concluded successfully. As predicted. Your reward, {player}.'],
    farewell: ['Until next time. May your margins be wide and your lists short.']
  },
  grumpy: {
    greeting: ['Oh. It is you. ...Fine. Good to see you. Do not make it weird.', 'Hmph. {player}. You look like you have been busy. Good. {catchphrase}.'],
    idle: ['The seagulls stole my sandwich again. I am not upset. I am just... noting it.'],
    morning: ['Morning. Too bright. But... I guess it is a nice day. Whatever.'],
    afternoon: ['Afternoon. Hot. Could be worse. Could be raining. ...I like rain, actually.'],
    evening: ['Evening. Finally, some peace. You can stay, though.'],
    night: ['Why are you up? ...Fine, I am up too. Do not tell anyone.'],
    taskCompleted: ['Hmph. You finished "{task}". ...That is actually impressive.', 'Not bad. Not bad at all. {catchphrase}.'],
    bigTaskCompleted: ['You did "{task}"?! I... I mean, I always knew you could. Obviously.'],
    encourage: ['Look. Just do one thing. The smallest one. Then we will talk.'],
    questOffer: ['I need something done. Well, you need it done. It is your own stuff. Take it?'],
    questComplete: ['You actually did it. Hmph. Here. Take your reward before I get sentimental.'],
    farewell: ['Yeah, yeah, see you. ...Come back soon. I mean it.']
  },
  dreamy: {
    greeting: ['Oh, {player}... you look like a little shooting star today.', 'Hello, hello... I was dreaming about clouds shaped like teacups. {catchphrase}.'],
    idle: ['Do you think fish dream of flying? I think they do. Every night.'],
    morning: ['Morning feels like a blank page painted in pastel, does it not?'],
    afternoon: ['The afternoon light is like honey poured over everything.'],
    evening: ['Evening... when the sky blushes and the island hums softly.'],
    night: ['The moon is listening, {player}. Tell it something nice about yourself.'],
    taskCompleted: ['"{task}" floated away like a petal on the breeze. How lovely...', 'You did it... I saw a sparkle fly up from your checklist.'],
    bigTaskCompleted: ['"{task}"... done? It feels like the stars rearranged themselves for you.'],
    encourage: ['Even the moon takes a whole month to become full. Go gently.'],
    questOffer: ['I had a dream about a little quest... would you like to make it real?'],
    questComplete: ['The dream came true... thanks to you. Here, a little piece of magic.'],
    farewell: ['Drift safely, {player}... until our paths swirl together again.']
  },
  fancy: {
    greeting: ['Darling {player}! How positively delightful to see you!', 'Oh, it is you! You always add such sparkle to {island}. {catchphrase}!'],
    idle: ['I rearranged my teacups by elegance. It took all morning. Worth it.'],
    morning: ['Good morning, dear! A fresh day deserves a fabulous start.'],
    afternoon: ['Afternoon tea is not a meal, it is a lifestyle. Join me sometime?'],
    evening: ['Evening is when everything looks its most glamorous. Including you.'],
    night: ['A night under the stars? How terribly romantic. Do get your beauty sleep.'],
    taskCompleted: ['"{task}" complete! Simply exquisite work, darling.', 'Brava! A finished task is the finest accessory. {catchphrase}!'],
    bigTaskCompleted: ['You conquered "{task}"! Someone fetch a tiara, this calls for one!'],
    encourage: ['Chin up, dear. Even the finest gowns are sewn one stitch at a time.'],
    questOffer: ['I have a rather charming little quest for you. Shall we?'],
    questComplete: ['Marvelous! Quest complete! Do accept this small token of admiration.'],
    farewell: ['Ta-ta for now, darling! Stay fabulous!']
  },
  shy: {
    greeting: ['Oh! Um... hi, {player}. I am glad you came by.', 'H-hello... I was hoping I would see you today. {catchphrase}.'],
    idle: ['I found a really nice shell today. ...I could show you, if you want.'],
    morning: ['G-good morning... the quiet mornings are my favorite.'],
    afternoon: ['Um, good afternoon... I hope your day is going gently.'],
    evening: ['The evening is so calm... I feel braver when it is calm.'],
    night: ['Oh, you are up too...? It is nice to have company in the quiet.'],
    taskCompleted: ['You finished "{task}"... that is really great. I mean it!', 'Um... yay! You did it! {catchphrase}.'],
    bigTaskCompleted: ['"{task}"... that was a big one. You are so brave, {player}.'],
    encourage: ['It is okay to go slow... I go slow too. We can be slow together.'],
    questOffer: ['Um... if it is not too much trouble... would you like a little quest?'],
    questComplete: ['You did it... thank you so much. I, um, wrapped this for you.'],
    farewell: ['Bye, {player}... um, come back soon? Only if you want!']
  }
};
