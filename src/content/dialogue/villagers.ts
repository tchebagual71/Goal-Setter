/** Lines unique to individual villagers. OWNER: content agent. */
import type { VillagerId } from '../../core/types';
import type { LineTable } from './types';

export const VILLAGER_LINES: Record<VillagerId, LineTable> = {
  v_pemmi: {
    greeting: ['{player}! I added "say hi to {player}" to my clipboard, and now I get to check it off!'],
    welcomeNew: ['Welcome to Sprout Cove! I am Pemmi, official greeter, unofficial cheerleader. Your list is your quest log here!'],
    taskCompleted: ['Clipboard update: "{task}", done! I am writing it in big letters. {catchphrase}!'],
    encourage: ['Pick one thing, any thing. I will hold the clipboard, you hold the checkmark!'],
    home: ['Clipboard update: one {stage}, built entirely out of finished tasks! I am underlining it twice. {catchphrase}!']
  },
  v_rufflo: {
    idle: ['My wool is extra fluffy today... perfect for a nap... want to borrow a corner?'],
    taskCompleted: ['You did "{task}"... I will count it instead of sheep tonight.'],
    noTasks: ['No tasks...? Then it is official nap time. Mm, cozy.']
  },
  v_dashka: {
    greeting: ['Coach Dashka reporting! Water bottle? Check. Good attitude? Check. You? Check!'],
    comboHigh: ['{count} in a row! That is a combo streak worthy of a victory lap! Go go go!'],
    morning: ['Morning laps done! Your turn: one tiny task as a warm-up!']
  },
  v_quimby: {
    idle: ['I wrote a poem on a petal: "Little task, little light, you made the whole day bright."'],
    spring: ['Spring! The petals are writing poems on the wind. Can you read them?'],
    gift: ['I pressed this {item} between two daydreams for you. La-dee-dum.']
  },
  v_saffi: {
    outfitCompliment: ['That ensemble, {player}! Coordinated, confident, simply divine.'],
    taskCompleted: ['"{task}" complete? A tidy list is the height of fashion, darling.'],
    afternoon: ['I set out the orchard tea set. Lavender, peach or rose? Simply divine choices.']
  },
  v_hobnob: {
    idle: ['Petals in my porridge again. ...They do make it look nice. Hmph, fine.'],
    bigTaskCompleted: ['"{task}"? That is the kind of hard work I respect. Hmph. Good job. Really.'],
    farewell: ['Go on, then. The trees and I will be here. ...Thanks for visiting.']
  },
  v_wendle: {
    summer: ['Summer swim season! Splash on! I will race you to the buoy.'],
    streak: ['{streak} days! That is like {streak} laps of the shoals! Splash on!'],
    greeting: ['Hey {player}! Just slid in from the waves. Belly-first, as always!']
  },
  v_coralie: {
    greeting: ['Ribbit-yay! {player} is here! The crabs and I were just talking about you.'],
    questComplete: ['You did it! I am throwing a tidepool party in your honor! Ribbit-yay!'],
    firstTaskToday: ['First task of the day! The starfish are doing a little wave for you!']
  },
  v_ploof: {
    greeting: ['Oh! {player}. I, um, put a lucky pebble in your pocket. Did you notice?'],
    encourage: ['Big things can feel scary... but you can carry them one pebble at a time.'],
    gift: ['This {item} is for you... um, I hope you like it. Um, yay.']
  },
  v_fennick: {
    idle: ['My stump library has a new book: "The Art of the Small Step". Footnote: wow, so relevant.'],
    taskCompleted: ['"{task}" complete. I am adding it to the hollow\'s great archive of good days.'],
    autumn: ['Autumn in the Hollow means crunchy leaves and very long reading sessions.']
  },
  v_grizzwold: {
    greeting: ['Eh, {player}. Got something that needs fixing? Besides my mood? Eh, not bad, seeing you.'],
    overdueCleared: ['"{task}" got sorted. Late is still done. Eh, not bad. Not bad at all.'],
    night: ['Night shift at the workbench. Do not tell anyone I put bows on everything.']
  },
  v_tavi: {
    morning: ['Hoo, splendid morning! I have already logged three boats and one very confused seagull.'],
    questOffer: ['Hoo! I have prepared a small itinerary for your day, should you wish to sail it.'],
    landmark: ['I have recorded your landmark in the harbor charts. Ships navigate by it now. Hoo, splendid!']
  },
  v_zinnow: {
    taskCompleted: ['"{task}" done? That deserves a dumpling! Oink-credible work!'],
    evening: ['The pier lanterns are glowing and the dumplings are steaming. Perfect evening!'],
    birthday: ['It is my birthday! I made 100 dumplings and I am naming one after you!']
  },
  v_velvetta: {
    outfitCompliment: ['How marvelous! That look belongs on a runway, {player}. Or at least on the pier.'],
    bigTaskCompleted: ['"{task}"! That deserves a gown made of lantern silk. How marvelous!'],
    greeting: ['Ah, {player}! Twirl for me. Mm, yes. You are glowing today.']
  },
  v_nubbin: {
    winter: ['Snow day! Frostberry cocoa is ready. Snuggle up with me.'],
    encourage: ['Wrap up in a blanket and do one small thing. Then more blanket. Snuggle up.'],
    comeback: ['Oh, {player}... you are back. I kept the cocoa warm. It is always warm.']
  },
  v_aurelo: {
    idle: ['I made a tiny snow bunny last night... oh gosh, you found it? It was for you.'],
    taskCompleted: ['You finished "{task}"... oh, gosh, that is really wonderful.'],
    welcomeNew: ['Oh! Hello... welcome to Frostberry. It is cold, but, um, the friends are warm.']
  },
  v_pazo: {
    greeting: ['Morning hike done, {player}! The mesa looks amazing from up top. Full steam!'],
    goalCompleted: ['You climbed the whole mountain! "{task}" is done! Full steam celebration!'],
    encourage: ['Big climbs are just a lot of small steps. I will be right behind you.']
  },
  v_ruddle: {
    gift: ['I made this {item} by the hot spring... it is a bit wobbly. If you like.'],
    taskCompleted: ['"{task}" is done... that is really nice. I am happy for you.'],
    evening: ['The hot spring glows at sunset... you can sit with me, if you like.']
  },
  v_selenne: {
    night: ['I named a star after you tonight, {player}. It is the one that twinkles when you smile.'],
    goalCompleted: ['"{task}" is complete... a new star just fell on the atoll. Starry-eyed and proud.'],
    greeting: ['Hello, {player}... your constellation looks extra bright tonight.']
  },
  v_orbin: {
    idle: ['By my charts, the crystal tide rises 3 cm whenever someone finishes a task. Science!'],
    streak: ['A {streak}-day streak! By my charts, that is statistically delightful.'],
    questProgress: ['By my charts, only {count} remaining! Trajectory: excellent.']
  }
};
