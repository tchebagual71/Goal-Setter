// Scenario sets for the audio measurement harness: `node scenarios.mjs <set>` prints JSON for run.mjs.
const moods = ['breezy', 'sunny', 'mellow', 'mysterious', 'festive', 'snowy', 'warm', 'dreamy'];
const phases = ['dawn', 'day', 'dusk', 'night'];
const sfx = ['tap', 'open', 'close', 'toggle', 'add', 'complete', 'undo', 'coin', 'star', 'drop', 'rareDrop', 'levelUp', 'unlock', 'purchase', 'error', 'footstep', 'splash', 'gift', 'questOffer', 'questComplete', 'equip', 'place', 'pickup', 'travel', 'chime', 'pop', 'whoosh'];
const instruments = ['epiano', 'pluck', 'marimba', 'bell', 'kalimba', 'flute', 'pad', 'musicbox'];
const maxVolume = { masterVolume: 1, musicVolume: 1, sfxVolume: 1 };
/** A ducked celebration as the game plays it: task sting, star, level-up fanfare, unlock swell. */
const celebration = [
  { t: 20, do: 'duck', value: true },
  { t: 20, do: 'sfx', name: 'complete' },
  { t: 20, do: 'sfx', name: 'star', opts: { delay: 0.35 } },
  { t: 21.2, do: 'sfx', name: 'levelUp' },
  { t: 21.7, do: 'sfx', name: 'unlock', opts: { volume: 0.8 } },
  { t: 26, do: 'duck', value: false }
];
/** Worst case: four fanfares at the same instant on top of un-ducked music. */
const pileUp = [
  { t: 20, do: 'sfx', name: 'complete' },
  { t: 20, do: 'sfx', name: 'star', opts: { delay: 0.35 } },
  { t: 21.2, do: 'sfx', name: 'levelUp' },
  { t: 21.7, do: 'sfx', name: 'unlock', opts: { volume: 0.8 } },
  { t: 24, do: 'sfx', name: 'rareDrop' },
  { t: 24, do: 'sfx', name: 'complete' },
  { t: 24, do: 'sfx', name: 'levelUp' },
  { t: 24, do: 'sfx', name: 'unlock' }
];

const sets = {
  /** Every mood at every time of day, 120 s each: loudness, peaks, click count. */
  music: () => Object.fromEntries(moods.flatMap((m) => phases.map((p) => [`${m}_${p}`, { dur: 120, mood: m, phase: p, from: 4 }]))),
  /** Every sound effect on its own, plus a line of villager babble. */
  sfx: () => ({
    ...Object.fromEntries(sfx.map((s) => [s, { dur: 3, music: false, steps: [{ t: 0.1, do: 'sfx', name: s }] }])),
    babble: { dur: 3, music: false, steps: [...'Hello there, lovely day!'].map((c, i) => ({ t: 0.1 + i * 0.06, do: 'babble', name: c })) }
  }),
  /** Single instruments, for balancing MUSIC_MIX.instrument. */
  instruments: () =>
    Object.fromEntries(
      instruments.flatMap((i) => [440, 880].map((f) => [`${i}_${f}`, { dur: 6, music: false, steps: Array.from({ length: 10 }, (_, k) => ({ t: 0.1 + k * 0.5, do: 'inst', name: i, value: f })) }]))
    ),
  /** 240 s renders: node counts, tick cost, level creep (30 s windows), DC offset. */
  perf: () => ({
    perf240: { dur: 240, mood: 'breezy', phase: 'day', windowS: 30 },
    perf240_busy: {
      dur: 240,
      mood: 'festive',
      phase: 'day',
      windowS: 30,
      steps: [
        ...Array.from({ length: 230 }, (_, i) => ({ t: 2 + i, do: 'sfx', name: sfx[i % sfx.length] })),
        { t: 60, do: 'mood', name: 'snowy' },
        { t: 120, do: 'mood', name: 'dreamy' },
        { t: 180, do: 'mood', name: 'sunny' }
      ]
    }
  }),
  /** Volume settings, mute, celebrations and what the limiter does to each mood. */
  mix: () => ({
    celebration: { dur: 30, mood: 'festive', steps: celebration, from: 19, to: 28 },
    celebration_nolimiter: { dur: 30, mood: 'festive', steps: celebration, from: 19, to: 28, bypassDynamics: 'limiter' },
    pileup_default: { dur: 30, mood: 'festive', steps: pileUp, from: 19, to: 28 },
    pileup_maxvol: { dur: 30, mood: 'festive', settings: maxVolume, steps: pileUp, from: 19, to: 28 },
    music_maxvol: { dur: 60, mood: 'festive', settings: maxVolume, from: 4 },
    mute_music: { dur: 20, mood: 'festive', settings: { musicVolume: 0 }, from: 4 },
    mute_master: { dur: 20, mood: 'festive', settings: { masterVolume: 0 }, steps: [{ t: 5, do: 'sfx', name: 'complete' }], from: 4 },
    ...Object.fromEntries(
      moods.flatMap((m) => [
        [`${m}_day`, { dur: 60, mood: m, phase: 'day', from: 3 }],
        [`${m}_day_nolimiter`, { dur: 60, mood: m, phase: 'day', from: 3, bypassDynamics: 'limiter' }]
      ])
    )
  }),
  /** Transitions: home in/out, travel, time of day, hide/show. */
  transitions: () => ({
    home: { dur: 70, mood: 'breezy', phase: 'day', from: 3, windowS: 10, steps: [{ t: 23, do: 'home', value: true }, { t: 43, do: 'home', value: false }] },
    hideshow: { dur: 90, mood: 'sunny', phase: 'day', from: 3, windowS: 10, steps: [{ t: 30, do: 'hide' }, { t: 50, do: 'show' }] },
    journey: {
      dur: 240,
      mood: 'breezy',
      phase: 'dawn',
      windowS: 30,
      steps: [
        { t: 20, do: 'phase', name: 'day' },
        { t: 45, do: 'home', value: true },
        { t: 60, do: 'home', value: false },
        { t: 70, do: 'sfx', name: 'travel' },
        { t: 70, do: 'mood', name: 'mellow' },
        { t: 100, do: 'phase', name: 'dusk' },
        { t: 130, do: 'mood', name: 'festive' },
        { t: 131, do: 'mood', name: 'snowy' },
        { t: 150, do: 'phase', name: 'night' },
        { t: 175, do: 'duck', value: true },
        { t: 180, do: 'duck', value: false },
        { t: 190, do: 'mood', name: 'dreamy' },
        { t: 205, do: 'home', value: true },
        { t: 215, do: 'phase', name: 'dawn' },
        { t: 225, do: 'home', value: false }
      ]
    }
  })
};

/* ---------- reward ladder (stings.ts) ---------- */
const stingNames = ['check', 'combo', 'coinTick', 'starTick', 'xpTick', 'firstToday', 'dayClear', 'streak', 'suspense'];
const rungs = ['tick', 'pop', 'burst', 'big'];
/** What one completion plays: the press, the combo figure, then coins and stars landing. */
const completion = (t, step, rung, coins = 6, stars = 2) => [
  { t, do: 'sting', name: 'check' },
  { t: t + 0.25, do: 'sting', name: 'combo', opts: { step, rung } },
  ...Array.from({ length: coins }, (_, i) => ({ t: t + 0.95 + i * 0.045, do: 'sting', name: 'coinTick', opts: { step: i, volume: 0.7 } })),
  ...Array.from({ length: stars }, (_, i) => ({ t: t + 1.1 + i * 0.08, do: 'sting', name: 'starTick', opts: { step: i, volume: 0.75 } }))
];
sets.stings = () => ({
  ...Object.fromEntries(stingNames.filter((n) => n !== 'combo').map((n) => [`sting_${n}`, { dur: 3.5, music: false, steps: [{ t: 0.1, do: 'sting', name: n, opts: { step: 3 } }] }])),
  ...Object.fromEntries(rungs.flatMap((r) => [0, 7, 15].map((st) => [`combo_${r}_${st}`, { dur: 3.5, music: false, steps: [{ t: 0.1, do: 'sting', name: 'combo', opts: { step: st, rung: r } }] }]))),
  ...Object.fromEntries(rungs.map((r) => [`complete_${r}`, { dur: 4, music: false, steps: completion(0.1, 4, r, r === 'big' ? 12 : 6, r === 'big' ? 4 : 2) }])),
  /** Eight quick completions over the busiest music: the day's tune climbing, 1.2 s apart. */
  chain_over_music: { dur: 34, mood: 'festive', settings: maxVolume, from: 19, to: 32, steps: Array.from({ length: 8 }, (_, i) => completion(20 + i * 1.2, i, i % 3 === 2 ? 'burst' : 'pop')).flat() },
  /** Worst case: five completions in the same instant (a pile), then a big task with a level-up, a day-clear and a drop reveal. */
  pile_over_music: {
    dur: 34,
    mood: 'festive',
    settings: maxVolume,
    from: 19,
    to: 32,
    steps: [
      ...Array.from({ length: 5 }, (_, i) => completion(20, i, 'burst')).flat(),
      ...completion(23, 6, 'big', 12, 4),
      { t: 23.7, do: 'sting', name: 'dayClear' },
      { t: 24.2, do: 'sfx', name: 'levelUp' },
      { t: 25.5, do: 'sting', name: 'suspense' },
      { t: 26.45, do: 'sfx', name: 'rareDrop' }
    ]
  },
  pile_nolimiter: { dur: 26, mood: 'festive', settings: maxVolume, from: 19, to: 25, bypassDynamics: 'limiter', steps: Array.from({ length: 5 }, (_, i) => completion(20, i, 'burst')).flat() }
});

const set = process.argv[2];
if (!sets[set]) {
  console.error(`usage: node scenarios.mjs <${Object.keys(sets).join('|')}>`);
  process.exit(1);
}
console.log(JSON.stringify(sets[set]()));
