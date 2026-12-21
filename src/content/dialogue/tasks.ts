/** Generic reactions to real-task progress. OWNER: content agent. */
import type { LineTable } from './types';

export const TASK_LINES: LineTable = {
  taskCompleted: [
    'You finished "{task}"! That is wonderful, {player}!',
    'Woo! "{task}" is done! Look at you go!',
    'Check! Another one off the list. I am doing a happy dance.',
    '"{task}"? Done and dusted! The island feels tidier already.',
    'Yay! Every little task is a little victory.',
    'Nice one! I saw that checkmark sparkle from over here.'
  ],
  bigTaskCompleted: [
    'Whoa, "{task}" was a big one! I am so proud of you!',
    'You did "{task}"! That took real courage. Take a bow!',
    'A big task, finished! I think the whole island just cheered.',
    'That was huge, {player}! Treat yourself to something nice.',
    'Big task conquered! You make it look easy, but I know it was not.'
  ],
  goalCompleted: [
    'You completed your goal "{task}"! A landmark is rising on {island}!',
    'A whole goal, finished! Step by step, you built something amazing.',
    'Look what you made, {player}! "{task}" will stand here forever.',
    'Goal complete! I may have cried a little. Happy tears!',
    '"{task}" is finished! Every small step was a brick, and now look!'
  ],
  streak: [
    '{streak} days in a row! You are on a lovely roll.',
    'A {streak}-day streak! Steady and sweet, just like you.',
    'Day {streak} of showing up for yourself. That is beautiful.',
    'Your streak is at {streak}! But hey, even one day is something to celebrate.',
    '{streak} days of little wins! Grace days are here if life gets busy, so no worries.',
    'Look at that, {streak} days! Your future self is waving a tiny flag.'
  ],
  comboHigh: [
    '{count} tasks today?! You are on fire! The cozy kind!',
    'Combo x{count}! The island is buzzing with your energy.',
    'Wow, {count} in one day! Remember to take a breather too.',
    'That is {count} tasks! I need to sit down just from watching.',
    '{count} tasks and counting! Do not forget a snack break, superstar.'
  ],
  firstTaskToday: [
    'First task of the day! That is always the hardest one. Nice!',
    'And we are off! "{task}" kicks off the day.',
    'The first checkmark of the day is my favorite sound.',
    'Day started, task done. Whatever comes next is a bonus!'
  ],
  overdueCleared: [
    '"{task}" finally got its happy ending! Better late than great!',
    'You cleared something that was waiting. That feels so good, right?',
    'No more "{task}" floating around! What a relief.',
    'Things get done when they get done. And you did it!'
  ],
  encourage: [
    'You do not have to do everything. Just one small thing is plenty.',
    'Take it one step at a time, {player}. I believe in you.',
    'Even tiny progress is still progress!',
    'If today feels heavy, pick the smallest task. That still counts.',
    'You have done hard things before. This one is no different.',
    'Remember: resting is part of the plan, too.'
  ],
  noTasks: [
    'Your list is clear! Want to add something fun to look forward to?',
    'No tasks right now? Maybe jot down one tiny thing for tomorrow.',
    'An empty list is so peaceful. Enjoy it, or add a little goal!',
    'All clear! When something pops into your head, I will be here to cheer.',
    'Nothing on the list? Perfect time for a stroll around {island}.'
  ]
};
