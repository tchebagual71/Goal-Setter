/**
 * What each villager says on their birthday: `greeting` opens the chat, `wish` introduces their birthday
 * quest (it wraps the player's real tasks like every bonus quest), `party` is said when the quest reward is
 * claimed and the party starts, `keepsake` when they hand over the party keepsake.
 * Tokens: {player} {villager} {island} {catchphrase}; `keepsake` may also use {item}. Max 140 characters.
 * OWNER: villagers (content entries).
 */
import type { VillagerId } from '../../core/types';

export interface BirthdayLines {
  greeting: string;
  wish: string;
  party: string;
  keepsake: string;
}

export const BIRTHDAY_LINES: Record<VillagerId, BirthdayLines> = {
  v_pemmi: {
    greeting: 'It is my birthday, {player}! It is the top item on my clipboard, in glitter pen! {catchphrase}!',
    wish: 'My birthday wish is on the clipboard too: watch my favorite person tick off a couple of things today!',
    party: 'Wish granted! Party at the cove! I am reading your wins aloud AND there is cake!',
    keepsake: 'Every guest gets a party favor, and the guest of honor is you: one {item}!'
  },
  v_rufflo: {
    greeting: 'Mm... it is my birthday today... I am celebrating with an extra nap. You are invited.',
    wish: 'My wish is small... get a couple of things off your list... then come and rest with me.',
    party: 'You did it... this is the coziest party I ever had... everyone whisper "hooray"...',
    keepsake: 'Here... a {item}... I stayed awake long enough to wrap it. Mostly.'
  },
  v_dashka: {
    greeting: 'BIRTHDAY LAP! It is my birthday, {player}! I ran one lap for every year! Go go go!',
    wish: 'Birthday wish: do a couple of tasks with me cheering! Best present I could get!',
    party: 'That was the perfect present! Victory party! Everybody jump! Higher!',
    keepsake: 'And the party prize goes to my favorite teammate: a {item}! You earned it!'
  },
  v_quimby: {
    greeting: 'It is my birthday, {player}. The blossoms made me a crown before I even woke up. La-dee-dum.',
    wish: 'I wished on a petal: that you would finish a thing or two today, and feel light after.',
    party: 'The wish came true. Listen, the whole orchard is rustling like applause.',
    keepsake: 'A birthday should end with a gift, so I am giving one: a {item}, for you.'
  },
  v_saffi: {
    greeting: 'It is my birthday, darling. I have arranged the entire orchard by shade of pink. Do admire it.',
    wish: 'My one wish is terribly simple: a tidy little pair of finished tasks from you. Any will do.',
    party: 'Exquisite! Now it is a proper soiree. Teacups up, everyone. To {player}!',
    keepsake: 'No guest of mine leaves without a favor. For you, a {item}. Simply divine.'
  },
  v_hobnob: {
    greeting: 'It is my birthday. Do not make a fuss. ...A small fuss is permitted.',
    wish: 'If you must get me something, get a couple of your own chores done. That is all I want. Hmph.',
    party: 'Hmph. You actually did it. Fine. This is a party now. I baked. Do not look so surprised.',
    keepsake: 'Take this {item} home. It is a party favor. Everyone gets one. You get the good one.'
  },
  v_wendle: {
    greeting: 'Birthday belly-slide! Wheee! It is my birthday, {player}! Splash on!',
    wish: 'Birthday wish: knock out a couple of tasks, then we race to the party! Deal?',
    party: 'You made it! Beach party! Everybody slide! Last one in is still a winner!',
    keepsake: 'Party prize for my race buddy: a {item}! Carry it like a trophy!'
  },
  v_coralie: {
    greeting: 'IT IS MY BIRTHDAY! The crabs made me a seaweed banner! Ribbit-yay, {player}, you came!',
    wish: 'My birthday wish is a party for YOU! Finish a couple of tasks and I will have a reason!',
    party: 'Reason found! Double party! Mine and yours! Everybody hop! Ribbit-yay!',
    keepsake: 'Party favors! The crabs wrapped yours themselves. It is a {item}!'
  },
  v_ploof: {
    greeting: 'Um... it is my birthday today. I was not going to say. But I wanted you to know.',
    wish: 'I do not need anything... but if you finished a couple of small things, that would feel like a present.',
    party: 'Oh... you did. Everyone came over. It is a real party. For me. Um, yay!',
    keepsake: 'I, um, saved the best favor for you. It is a {item}. Thank you for coming.'
  },
  v_fennick: {
    greeting: 'Today is my birthday, {player}. I am one chapter older. Footnote: wow, the plot is good so far.',
    wish: 'My wish is a short story with a happy ending: you, a couple of tasks, the words "all done".',
    party: 'A happy ending, as requested. The stump library is closed for a party. First time ever.',
    keepsake: 'Every good story ends with a keepsake. Yours is a {item}.'
  },
  v_grizzwold: {
    greeting: 'Eh. It is my birthday. Somebody hung streamers on my workbench. I have not taken them down.',
    wish: 'Want to give me something? Sort out a couple of your own jobs today. Best gift going.',
    party: 'Eh, not bad. Not bad at all. Fine, it is a party. Somebody pass the cake before I grumble.',
    keepsake: 'Here. A {item}. With a bow on top. It is tradition. Do not read into it.'
  },
  v_tavi: {
    greeting: 'Hoo! The harbor log reads "birthday of the harbormaster" today. In my own handwriting, I admit.',
    wish: 'One birthday wish for the log: a couple of your tasks, completed and entered. Nothing would please me more.',
    party: 'Hoo, splendid! Entered and underlined. Ring the harbor bell, we are having a party!',
    keepsake: 'A favor from the harbor party, logged under your name: one {item}.'
  },
  v_zinnow: {
    greeting: 'It is my birthday! I made a hundred dumplings and a dumpling-shaped cake! Come here, {player}!',
    wish: 'Birthday wish! You finish a couple of tasks, I steam the celebration batch! Deal? Deal!',
    party: 'Oink-credible! Celebration batch is up! Party on the pier! Everybody grab a plate!',
    keepsake: 'And no one leaves my party without a present. For you, a {item}!'
  },
  v_velvetta: {
    greeting: 'It is my birthday, {player}, and I am wearing the lantern silk. Yes, the good one. Twirl with me.',
    wish: 'My wish, since you ask: a couple of your tasks, finished with style. That is the present.',
    party: 'How marvelous! The best-dressed party on the pier, and you are its guest of honor.',
    keepsake: 'A parting favor, chosen for you personally: a {item}. One has standards, even at parties.'
  },
  v_nubbin: {
    greeting: 'It is my birthday... I woke up specially. The cocoa has sprinkles today. Snuggle up.',
    wish: 'My birthday wish... a couple of your tasks, done at a nice slow pace... then cocoa together.',
    party: 'Oh... you did them. A birthday party under blankets... this is the very best kind.',
    keepsake: 'Before I doze off... this is for you. A {item}. Happy my-birthday, {player}.'
  },
  v_aurelo: {
    greeting: 'Oh... um. It is my birthday today. I carved a little snow cake. It has a candle and everything.',
    wish: 'If I could wish for something... maybe you finishing a couple of things? I would be so glad. Oh, gosh.',
    party: 'Oh, gosh. Everyone is here. You did that. It is the nicest birthday I have had.',
    keepsake: 'I, um, kept one favor aside for you. A {item}. Please take it.'
  },
  v_pazo: {
    greeting: 'Birthday summit! I climbed the mesa at dawn and yelled "it is my birthday"! Full steam, {player}!',
    wish: 'Birthday wish from the top: you tackle a couple of tasks today. I will be your base camp!',
    party: 'Summit reached! Party at base camp! Everybody up! Full steam!',
    keepsake: 'Every climber gets a summit prize. Yours is a {item}!'
  },
  v_ruddle: {
    greeting: 'It is, um, my birthday. I made a cake-shaped pot. It wobbles. Come and see, if you like.',
    wish: 'I only have a small wish... a couple of your tasks, finished. That would make my day.',
    party: 'You did it... and everyone came to the spring. I am very happy. This is a good party.',
    keepsake: 'I set this aside for you... a {item}. For coming to my birthday. If you like.'
  },
  v_selenne: {
    greeting: 'It is my birthday, {player}. A star fell at midnight, right on time. Starry-eyed already.',
    wish: 'I wished on it: that you would finish a thing or two today, and feel the sky get lighter.',
    party: 'The wish landed. Look up. Even the stars are having a party tonight.',
    keepsake: 'A star-party favor, saved for you: a {item}.'
  },
  v_orbin: {
    greeting: 'By my charts, today is my birthday. I checked three calendars and a tide table. All agree!',
    wish: 'Birthday hypothesis: if {player} completes a couple of tasks, this day becomes optimal. Shall we test it?',
    party: 'Hypothesis confirmed! Result: a party. Margin of error: none. Cake for all observers!',
    keepsake: 'For my co-author on today\'s experiment, a {item}.'
  }
};
