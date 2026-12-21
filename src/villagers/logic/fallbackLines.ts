/**
 * Built-in lines used when the content pack has no line for a context, so villagers always have
 * something kind to say. Content lines (src/content) take precedence whenever they exist.
 */
import type { DialogueContext } from '../../core/types';

export const FALLBACK_LINES: Record<DialogueContext, readonly string[]> = {
  greeting: ['Oh, hi {player}! Nice to see you.', 'Hey there, {player}! {catchphrase}'],
  idle: ['Just enjoying the breeze.', 'I love how quiet it is today.'],
  morning: ['Good morning, {player}! Fresh day, fresh start.', 'Morning! The dew is still sparkly.'],
  afternoon: ['Good afternoon, {player}! Having a nice day?', 'Afternoon sun is the best sun.'],
  evening: ['Evening, {player}. The sky is so pretty right now.', 'The day is winding down. Cozy time!'],
  night: ['Still up, {player}? Don\'t forget to rest.', 'The stars are out. Shh, the island is sleeping.'],
  spring: ['Everything is blooming! Spring is the best.', 'Smell that? Blossoms!'],
  summer: ['Phew, summer is toasty. Stay hydrated!', 'Perfect weather for the beach.'],
  autumn: ['Crunchy leaves everywhere. I love it!', 'Autumn makes me want a warm drink.'],
  winter: ['Brrr! Bundle up, {player}.', 'Winter makes everything feel so snug.'],
  taskCompleted: ['Nice one, {player}!', 'Look at you go!'],
  bigTaskCompleted: ['Whoa, that was a big one! Amazing, {player}!', 'You did the big thing! I\'m so proud!'],
  goalCompleted: ['A whole goal! The island will remember this, {player}!', 'You finished your goal! Let\'s celebrate!'],
  streak: ['{streak} days in a row! You\'re on a roll.', 'Another day, another win. {streak} days!'],
  comboHigh: ['{count} tasks today?! Unstoppable!', 'Wow, {count} already today! Take a breather too.'],
  firstTaskToday: ['First one of the day! Great start, {player}.', 'And the day begins with a win!'],
  overdueCleared: ['That one\'s off your plate! Better late than never.', 'Old task, cleared! Feels good, right?'],
  encourage: ['You\'ve got this. Maybe "{task}" next?', 'One small step at a time, {player}.'],
  noTasks: ['Your list is clear! Want to add something new?', 'Nothing on your list? Enjoy the calm!'],
  questOffer: ['Hey {player}, I have a little quest in mind for today!', 'I have a little challenge for you. It counts by itself!'],
  questProgress: ['How\'s my little quest going? Just {count} to go!', 'You\'re getting there! {count} more.'],
  questComplete: ['You did it! Here, I saved this for you.', 'All done? You\'re the best, {player}!'],
  gift: ['I made you something! It\'s {item}.', 'Here, {player}, a little gift: {item}!'],
  welcomeNew: ['Hi! I just moved to {island}. I\'m {villager}!', 'Hello neighbor! I\'m {villager}. This place is lovely.'],
  comeback: ['{player}! I missed you! Welcome back.', 'There you are! It\'s so good to see you again.'],
  birthday: ['Guess what? It\'s my birthday today!', 'It\'s my birthday! Thanks for stopping by, {player}.'],
  outfitCompliment: ['Ooh, I love your outfit today!', 'You look so stylish, {player}!'],
  landmark: ['That new landmark is incredible! You built that!', 'Have you seen the landmark? It\'s amazing!'],
  home: ['Your home is coming along beautifully, {player}!', 'A {stage}! Every finished task builds a little more.'],
  farewell: ['See you around, {player}!', 'Bye for now! {catchphrase}']
};
