/**
 * Lines a villager only says once the player has become their friend. One block per villager:
 * `friend` unlocks at 3 hearts, `close` at 6, `best` at 10 (the "best friend" set), and `gifts` holds what
 * they say when handing over the keepsake of each of those three milestones.
 * Tokens: {player} {villager} {island} {catchphrase}; gift lines may also use {item} (the keepsake's name).
 * Max 140 characters, same as every other line. OWNER: villagers (content entries).
 */
import type { VillagerId } from '../../core/types';

export interface FriendshipLines {
  friend: string[];
  close: string[];
  best: string[];
  /** Said when giving the keepsake for tier 1, 2 and 3. */
  gifts: [string, string, string];
}

export const FRIENDSHIP_LINES: Record<VillagerId, FriendshipLines> = {
  v_pemmi: {
    friend: [
      'I gave you your own page on my clipboard, {player}. It has a sticker on it. The good sticker.',
      'Friend fact: you walk a little faster after you finish something. I wrote that down!',
      'I practice your wins out loud before sunset reading. Just so I get the voice right. {catchphrase}!'
    ],
    close: [
      'Between us: some days my clipboard is empty too. Then I write "tried" and count it. It counts!',
      'I saved you a seat at sunset reading. It is the one with the best view of everybody clapping.',
      'You know what my favorite errand is? Coming over to see how you are. I do it on purpose.'
    ],
    best: [
      'Best friend bulletin: {player} arrived, and my whole clipboard got happier. {catchphrase}!',
      'I stopped writing "say hi to {player}" on my list. I do not need reminding. I just want to.',
      'If your list ever feels heavy, hand me a corner. Best friends carry clipboards together.'
    ],
    gifts: [
      'It is official, we are friends! I swept this up after your wins: a {item}. Shake it when you need a cheer!',
      'Clipboard says: close friends! That earns a {item}. I polished it with my own wing. {catchphrase}!',
      'Best friends, {player}! I had this {item} made so a little sunshine goes wherever you go.'
    ]
  },
  v_rufflo: {
    friend: [
      'I only share my good napping spot with friends... it is behind the big rock. Shh.',
      'You have a nice quiet way of showing up, {player}... it is restful... like you.',
      'I dreamed you finished your whole list... then we both had a snack. Good dream.'
    ],
    close: [
      'Some days I do one thing and then lie down... and that is a whole day. You get it. {catchphrase}.',
      'I kept the sunny patch warm for you... sit as long as you like... no rush... ever.',
      'When you rest, I rest better... I think that is what close friends are for.'
    ],
    best: [
      '{player}... you are my favorite person to be sleepy near. That is the highest thing I can say.',
      'Best friends do not need to talk much... *yawn*... but I always like when you do.',
      'If the day gets too big... come and find me. There is room on the wool. {catchphrase}.'
    ],
    gifts: [
      'We are friends now... so here. A {item}. I napped on it first... to make sure it works.',
      'Close friends share their dreams... I put one of mine in this {item} for you. It glows.',
      'Best friend... I knitted you a {item} between naps... it took a while. Worth every yawn.'
    ]
  },
  v_dashka: {
    friend: [
      'Teammate check-in! How are the legs? How is the list? How is the heart? All good? Go go go!',
      'I named one of my morning laps after you, {player}. It is the one with the nice downhill.',
      'Friends spot each other. You lift your list, I yell encouraging things. Fair trade!'
    ],
    close: [
      'Real talk: rest days are training too. I learned that the hard way. Take yours, okay?',
      'I do not count your tasks as reps anymore. I count the times you came back. Way more impressive!',
      'You are the only one who keeps up with my pep talks, {player}. Everyone else needs a water break.'
    ],
    best: [
      'There is my best friend! Jogging in place until you got here. Worth the wait. {catchphrase}!',
      'Best friend rule: whatever pace you pick today, that is the pace. I will match it!',
      'If I had a medal for showing up, {player}, you would be wearing a lot of medals.'
    ],
    gifts: [
      'Friends! Official! This {item} is yours, for the bravest move there is: starting!',
      'Close friends get the good hardware. One {item}! Two handles, because we lift together!',
      'Best friends! I vote you captain. Here is your {item}. Wear it proud, {player}! {catchphrase}!'
    ]
  },
  v_quimby: {
    friend: [
      'I wrote a petal poem with your name in it, {player}. It rhymes "you" with "you". It works.',
      'Friends see the same cloud differently. I saw a teapot. What did you see? La-dee-dum.',
      'I left a petal on your path this morning. If it blew away, it is somebody else\'s luck now.'
    ],
    close: [
      'Some days the words will not come. I sit under the tree anyway. Sitting counts, I decided.',
      'I keep the poems I never finished in a drawer. You may read them. Only you.',
      'When you tick something off, the orchard gets a little quieter. Like it is listening to you.'
    ],
    best: [
      'My best friend! The blossoms leaned your way when you came in. I saw them. {catchphrase}.',
      'I do not daydream about far places as much now. The nice things keep happening right here.',
      'If you ever lose your thread, {player}, I will hold the other end. That is the whole poem.'
    ],
    gifts: [
      'For my new friend: a {item}. One petal, one poem. It is about you, but it is shy about it.',
      'Close friends should have a little night sky. I caught this {item} for you. La-dee-dum.',
      'Best friend, this {item} grew in a daydream I had about you. It will never wilt. I checked.'
    ]
  },
  v_saffi: {
    friend: [
      'I have moved you to the good teacups, {player}. The ones with the gold rim. You are welcome.',
      'A friend\'s visit is the one thing I never tidy away. Do sit. Mind the peaches.',
      'I arranged the fruit by color today and thought, {player} would notice the gradient. And you did.'
    ],
    close: [
      'Confidentially, darling, my hallway cupboard is a disgrace. One shelf at a time. Even for me.',
      'I chose today\'s tea by your mood, not mine. That is a courtesy I extend to very few.',
      'You make an untidy day look rather charming, {player}. I do not say that lightly.'
    ],
    best: [
      'Ah, my dearest {player}. The orchard is simply divine today, and you improve it.',
      'I keep one chair by the window that nobody else may sit in. You know which one. It is yours.',
      'Should your day come apart at the seams, bring it here. We shall fold it nicely together.'
    ],
    gifts: [
      'To mark our friendship: a {item}, with your initial in gold. One does these things properly.',
      'For a close friend, a {item}. The contents are a secret. The ribbon is the point, darling.',
      'For my best friend, a {item}. I finished the stitching myself. It suits you. Simply divine.'
    ]
  },
  v_hobnob: {
    friend: [
      'You again. ...Good. I mean, fine. Sit if you are staying.',
      'I pruned the tree by your path. It was in the way. Not for any other reason.',
      'I suppose you count as a friend now. Do not make it strange. Hmph.'
    ],
    close: [
      'Some days nothing gets pruned and I just scowl at the orchard. It is still there next morning.',
      'I kept a note you never wrote. It says "thanks, Hobnob". I wrote it for you. Saves time.',
      'You are less noisy than most, {player}. That is the nicest thing I have said all week.'
    ],
    best: [
      'Hmph. There you are. I was not waiting. I was standing here in a waiting sort of way.',
      'Best friend. Fine. Yes. I said it. Do not make me say it twice.',
      'If your day goes badly, come and grumble with me. I am very good at it. We will sort it after.'
    ],
    gifts: [
      'Here. A {item}. It cracked, I fixed it. Friends get the fixed things. Take it before I change my mind.',
      'This {item} is yours. Every note in it is about you. I am not reading them out. Hmph.',
      'A {item}. For my best friend. I tied it myself, so it is crooked. Do not thank me. ...Fine, once.'
    ]
  },
  v_wendle: {
    friend: [
      'Friend lane is open! That is the lane next to mine. Calm water, good view of the buoy.',
      'I waved at you from the far buoy this morning, {player}! You did not see. I waved extra big!',
      'Warm-ups count as half the workout, and showing up counts as the other half. You are done!'
    ],
    close: [
      'Honest splash: some mornings the water is cold and I just float. Floating is still swimming.',
      'I slide slower when you walk with me. Turns out you see more of the shoals that way!',
      'You keep your own pace, {player}. That is real champion stuff. Took me years to learn it.'
    ],
    best: [
      'Best friend on deck! Belly-slide salute! Whoosh! {catchphrase}!',
      'I told the far buoy about you. It bobbed. That is a yes from a buoy.',
      'Rough water today? Grab a flipper, {player}. Best friends tow each other in.'
    ],
    gifts: [
      'We are friends! Splash on! This {item} is for your very first lap. Every lap after is a bonus.',
      'Close friends! Here, a {item}. Two handles, so we can both carry it to the beach!',
      'Best friend! You are captain of the whole shoal now. This {item} proves it. {catchphrase}!'
    ]
  },
  v_coralie: {
    friend: [
      'The crabs voted and you are officially a friend of the tidepool! It was unanimous! Ribbit-yay!',
      'I named a starfish after you, {player}! It waves with all five arms. Very you!',
      'Friends get the splashy tour. It is the regular tour, but I cheer at every stop!'
    ],
    close: [
      'Sometimes I throw a party and nobody is in the mood. Then it is a party for one. Still nice!',
      'I told the hermit crab your good news before you even got here. He clapped. Slowly, but he clapped!',
      'You do not have to be bouncy with me, {player}. Quiet days get a tiny party too.'
    ],
    best: [
      'MY BEST FRIEND IS HERE! Everybody look! Crabs, look! Ribbit-yay!',
      'I keep a party hat in my pocket just in case you finish something. I always need it!',
      'On the low-tide days, {player}, I will sit on the rock with you till the water comes back.'
    ],
    gifts: [
      'Friend present! I saved every sparkle from your wins in this {item}! Ribbit-yay!',
      'Close-friend present! One {item}, from me and all the crabs! We practiced the high five!',
      'Best-friend present! A {item}, so the sun comes with you. I am not crying, it is sea spray!'
    ]
  },
  v_ploof: {
    friend: [
      'Um... I picked a seat near you on purpose today. I hope that is okay.',
      'I found a pebble shaped like a checkmark. It made me think of you, {player}.',
      'You are easy to be quiet with. That is, um, my favorite kind of friend.'
    ],
    close: [
      'Sometimes I only manage one small thing all day. I thought that was bad. You made it feel okay.',
      'I have been putting two pebbles in your pocket lately. One for luck. One just because.',
      'I noticed you sigh before the hard ones, {player}. Then you do them anyway. That is brave.'
    ],
    best: [
      'Oh! {player}! I was hoping it was you. I am always hoping it is you. Um, yay.',
      'I told you something out loud before I even thought about it. I only do that with you.',
      'If a day is too loud, come and sort pebbles with me. We do not have to say a thing.'
    ],
    gifts: [
      'This is, um, a {item}. I picked each one on a different walk. Because we are friends now.',
      'I made you a {item}... it is you, waving. The smile was the hard part. I hope it is right.',
      'I knitted a {item} for my best friend. Every stitch is a thank-you I could not say. Um, yay.'
    ]
  },
  v_fennick: {
    friend: [
      'I have added a shelf to the stump library labeled "For {player}". Footnote: it is filling up.',
      'A friend is a reader who returns. You keep returning. I find that very well written.',
      'I recommended you a book in my head yesterday. You loved it. Imaginary you has fine taste.'
    ],
    close: [
      'I confess some books on my shelf are unread. I keep them for the promise. Lists work the same way.',
      'I dog-eared a page for you. I never dog-ear. Consider it the highest form of regard.',
      'You read the room as well as the page, {player}. That is rarer than first editions.'
    ],
    best: [
      'Ah, my best friend. Footnote: wow, I do like saying that.',
      'Every good story has a companion who walks the whole way. I checked the index. It is you.',
      'If you lose your place, {player}, I will have kept it. That is what bookmarks and best friends do.'
    ],
    gifts: [
      'To mark our friendship: a {item}. The leaf fell in my favorite chapter. Now it is yours.',
      'For a close friend, a {item}. No due date. Footnote: the best parts are underlined.',
      'For my best friend, {item}. For footnotes, small print and looking fondly at things.'
    ]
  },
  v_grizzwold: {
    friend: [
      'Eh. It is you. Pull up a crate. The good crate. Not that one.',
      'Fixed your gate latch while you were out. It was squeaking. Annoyed me. That is all.',
      'So we are friends. Eh, not bad. Do not go telling the whole hollow.'
    ],
    close: [
      'Some things on my bench have been "nearly fixed" for a year. Nearly is still closer than not.',
      'I only lend my good screwdriver to one person. You know who. Bring it back.',
      'You do not fuss when a thing takes a while, {player}. Rare. I noticed.'
    ],
    best: [
      'There is the one visitor I do not grumble about. Much. Eh, sit down.',
      'Best friend. Eh. Fine. Suits you. Suits me too, as it happens.',
      'When something of yours breaks, a plan or a day or a teapot, bring it round. We will mend it.'
    ],
    gifts: [
      'Take this {item}. Broke it, mended it, works better now. Friends get the mended ones.',
      'Here. A {item}. Found them all in my coat pockets. Every one is yours. Do not make a face.',
      'A {item} for my best friend. The bow is on top. It is always on top. Eh, not bad, right?'
    ]
  },
  v_tavi: {
    friend: [
      'Hoo! I have entered you in the harbor log under "friends". It is a short list and a good one.',
      'I lit the third lantern a little early today. It is the one that faces your side of the bay.',
      'A friend is a ship that keeps coming back to the same harbor. Welcome back, {player}.'
    ],
    close: [
      'I will admit the log has blank days. No boats, no notes. The harbor was still there after.',
      'I keep your arrivals in my own notebook, not the official one. Some records are personal.',
      'You plan like a good navigator, {player}. Loosely, and with room for weather.'
    ],
    best: [
      'Hoo, splendid! My best friend, right on time, which is whenever you arrive.',
      'I have stopped logging your visits. One does not count the tides. One simply trusts them.',
      'Should you ever drift, {player}, look for my lantern. I keep it lit for exactly that.'
    ],
    gifts: [
      'For a new friend, a {item}. It marked my place in a very good year. Hoo, splendid.',
      'For a close friend, a {item}. No return date in the log. I underlined the parts about harbors.',
      'For my best friend, {item}. To read the fine print of sea charts, and to look distinguished.'
    ]
  },
  v_zinnow: {
    friend: [
      'Friends get the corner dumpling! It is the crispy one! I have been saving it since this morning!',
      'I am working on a recipe called "The {player}". So far it is warm, and everybody wants seconds!',
      'You laugh at my stall jokes, {player}! Nobody laughs at the steam bun one. You are a keeper!'
    ],
    close: [
      'Some batches flop. Flat as a lily pad! I eat those myself and start again. Still dumplings!',
      'I keep your stool at the end of the counter. Somebody sat there once and I said, sorry, taken!',
      'You never ask for the fancy ones, {player}. So you get the fancy ones. That is how I work!'
    ],
    best: [
      'My best friend! Lanterns, light up! Oh wait, that was just me laughing. Oink-credible!',
      'The {player} special is on the board for good now. Top line. Nothing gets erased above it!',
      'Bad day? Sit. Eat. Say nothing or say everything. The dumplings and I have all evening.'
    ],
    gifts: [
      'For my new friend: a {item}! I caught every bit the day you made me cheer. Oink-credible!',
      'Close friends get a {item}! It is the hand I high-five you with, only shinier!',
      'Best friend! This {item} is shaped like the sun, because that is what you do to my stall!'
    ]
  },
  v_velvetta: {
    friend: [
      'I have opened a page for you in my sketchbook, {player}. It is titled "Promising".',
      'A friend may see the atelier before the hems are finished. Do not look at the left sleeve.',
      'You carry a to-do list the way one should carry a clutch. Lightly. How marvelous.'
    ],
    close: [
      'Between us, I unpicked the same seam four times this week. Even silk needs second tries.',
      'I set aside a ribbon in your color. Yes, you have a color. I decided months ago.',
      'You wear a quiet day rather well, {player}. Not everything must sparkle. Shocking, from me, I know.'
    ],
    best: [
      'My best friend has arrived and the whole pier just became better dressed. How marvelous!',
      'I design for many. I fuss over one. Stand still, {player}, your collar. There. Perfect.',
      'If a day comes unstitched, bring it to me. I have thread in every color, and all the time you need.'
    ],
    gifts: [
      'A token of friendship: a {item}. Your initial, in my own hand. One must have standards.',
      'For a close friend, a {item}, tied in lantern silk. Do not ask what is inside. Admire the bow.',
      'For my best friend, a {item}. Hand-finished, one of one. It was always going to be yours.'
    ]
  },
  v_nubbin: {
    friend: [
      'I poured you the friend cocoa... it is the regular cocoa... but with the big marshmallow.',
      'I saved the blanket with the nice edge for you, {player}... it is the best one for thinking.',
      'You are a warm sort of person... the snow notices... so do I.'
    ],
    close: [
      'Some days I only get as far as putting the kettle on... and that turns out to be enough.',
      'I woke up from a nap and thought, I hope {player} is being gentle with themselves... are you?',
      'There is a second mug on my shelf now... it is yours... nobody else uses it.'
    ],
    best: [
      'Oh... my best friend... come in, come in... the cocoa knew you were coming. Snuggle up.',
      'I stay awake a little longer when you visit... that is very rare for me... and very nice.',
      'When it all feels like a blizzard out there... my door is the one with the light on.'
    ],
    gifts: [
      'For my friend... a {item}. I tested it very thoroughly... for about three hours.',
      'Close friends should have a nightlight... this {item} has one of my best dreams in it.',
      'Best friend... I knitted this {item}... I kept dozing off, so it is extra long. Snuggle up.'
    ]
  },
  v_aurelo: {
    friend: [
      'Oh... I carved a little snow fox by your path. I, um, hoped you would be the one to find it.',
      'I am a bit less nervous when it is you, {player}. I thought you should know.',
      'You said hello first again today. Thank you. I was working up to it.'
    ],
    close: [
      'Some nights the snow will not hold a shape and I just watch it fall. Those nights are okay too.',
      'I started signing the sculptures I leave for you. Very small. Under the left foot.',
      'I saw you keep going on a hard day, {player}. I did not say anything. I am saying it now. Oh, gosh.'
    ],
    best: [
      'Oh! {player}. I do not blush as much with you now. Well. A little. The good kind.',
      'I made a sculpture of two friends on a bench. I think you can guess who. Oh, gosh.',
      'If a day goes all wrong, you can come and stand in the quiet with me. The snow does not mind.'
    ],
    gifts: [
      'This is, um, a {item}. I chose them one at a time, for you. Because we are friends. Oh, gosh.',
      'I made a {item}. Out of clay, so it will not melt. It is you. I hope the wave looks friendly.',
      'For my best friend. A {item}. I could not say all the thank-yous, so I knitted them instead.'
    ]
  },
  v_pazo: {
    friend: [
      'Trail buddy! I marked a rest bench on my map with your name. Best view on the mesa!',
      'Friends hike side by side, not single file. Come on up here, {player}!',
      'I checked the summit this morning. Still there. Still cheering for you. Full steam!'
    ],
    close: [
      'Truth from the trail: I turned back short of the top last week. The mountain did not mind.',
      'I carry two water bottles now. One is yours. Has been for a while.',
      'You know when to push and when to sit on a rock, {player}. Most climbers never learn that.'
    ],
    best: [
      'There is my best friend! I would know that stride from three switchbacks away! Full steam!',
      'Every summit photo I take now, I leave a space on the left. That is where you stand.',
      'Steep day? Clip in with me, {player}. Best friends climb on the same rope.'
    ],
    gifts: [
      'Friends! Here is a {item}, for the bravest step on any trail: the first one!',
      'Close friends share the trophy shelf. Take this {item}. Two handles. One for each of us!',
      'Best friend, you lead the next climb. This {item} makes it official. Full steam, captain!'
    ]
  },
  v_ruddle: {
    friend: [
      'I made the bench by the spring a bit wider... so two can sit. If you like.',
      'I think about what to say before you come, {player}. Then I forget it. It is nice anyway.',
      'You never laugh at the wobbly pots. That is how I knew we were friends.'
    ],
    close: [
      'Some pots fall in on the wheel. I used to feel bad. Now I just start a new one.',
      'I keep one pot on my windowsill that I will not give away. It has your thumbprint in it.',
      'You are patient with slow things, {player}. Clay likes that. So do I.'
    ],
    best: [
      'Oh... it is you. Good. The spring is warmer when you are here. I am sure of it.',
      'I said "best friend" to the kiln this morning to practice. It sounded right.',
      'If something feels too heavy, I am quite strong. We can carry it together. If you like.'
    ],
    gifts: [
      'This is a {item}... I found each one by the spring. They are for my friend. That is you.',
      'I made a {item}. It wobbles a bit. It is you, waving. I got the smile right, I think.',
      'A {item}... for my best friend. I knitted it with these big paws. It took all winter. If you like.'
    ]
  },
  v_selenne: {
    friend: [
      'I added a small star beside your name in my journal, {player}. It means "friend" in my notes.',
      'Friends share a sky. Tonight you may have the left half. It has the better comet.',
      'A star fell very slowly last night, as if it wanted me to tell you about it.'
    ],
    close: [
      'Some nights are cloudy and I name no stars at all. The sky is still up there. So are we.',
      'I drew our two constellations on the same page. They were always neighbors, it turns out.',
      'You have a steady light, {player}. Not the brightest every night. The one I look for first.'
    ],
    best: [
      'My best friend. The whole atoll went a little brighter just now. Starry-eyed, truly.',
      'I no longer wish on falling stars. I just tell them about you and let them go.',
      'On a dark night, {player}, look up. I will have left a light on in the sky for you.'
    ],
    gifts: [
      'For a new friend: a {item}. One petal that fell like a star, and a few words for you.',
      'For a close friend: a {item}. I caught it on the clearest night and wrote your name on the label.',
      'For my best friend: a {item}. It bloomed in a dream and stayed. It reminded me of you.'
    ]
  },
  v_orbin: {
    friend: [
      'By my charts, visits from {player} line up with unusually pleasant tides. Noted, with a star.',
      'I have reclassified you from "acquaintance" to "friend". The data was overwhelming.',
      'Friends ask one more question. So: how are you really? Take your time. I have graph paper.'
    ],
    close: [
      'My charts have gaps. Whole weeks. The tide came in regardless. I find that reassuring.',
      'I measured how long we talk. It keeps getting longer. I have stopped timing it.',
      'You change course without fuss, {player}. That is what good navigators and good scientists do.'
    ],
    best: [
      'By my charts, and by every instrument I own: best friend, confirmed. I checked twice for joy.',
      'I named a small tide after you. It is gentle, and it arrives exactly when it means to.',
      'When your numbers look bad, bring them here. We will find the error together. There always is one.'
    ],
    gifts: [
      'Evidence of friendship: one {item}. The leaf marks the page where I first wrote your name.',
      'For a close friend, a {item}. Borrow them as long as you like. My margin notes are in pencil.',
      'For my best friend: {item}. Calibrated for stargazing, tide charts and seeing the good in things.'
    ]
  }
};
