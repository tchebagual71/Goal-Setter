# Audio measurement harness

Renders the game's real audio code (engine, music scheduler, sfx, babble) into an `OfflineAudioContext`
with virtual timers, so minutes of audio render in seconds, and reports for each scenario:

- integrated loudness (BS.1770 K-weighted, gated), loudest 400 ms block, RMS, sample peak, 4x true peak
- click count (sample-to-sample jumps far above their surroundings; self-tested on every run)
- DC offset and loudness per time window (level creep)
- audio nodes created / disconnected / still live, and the cost of each scheduler tick

Nothing in the app imports this folder, so it is not part of the game bundle.

```sh
OUT=$(mktemp -d)                                   # a private directory, not dist/
MEASURE_OUT=$OUT npx vite build -c src/juice/audio/measure/vite.config.mjs
python3 -m http.server 4355 --bind 127.0.0.1 --directory $OUT &   # any plain static server
node src/juice/audio/measure/scenarios.mjs music > $OUT/music.json   # music | sfx | instruments | perf | mix | transitions
node src/juice/audio/measure/run.mjs http://127.0.0.1:4355/ $OUT/music.json            # add a directory to also save .wav files
```

Scenario options (`harness.ts`): `solo` mutes all music voices but one, `bypassDynamics: 'limiter'`
replaces the limiter and soft clipper by unity gain (the difference to the normal render shows whether
they are working), `steps` fire sfx, travel, time-of-day, home, duck, settings and hide/show events at
given times.

Mix targets these numbers are tuned against (default volume settings): music about -20 LUFS by day and
a little under at night, everyday sounds peaking between -15 and -8 dBFS, fanfares peaking near -4.5 dBFS
with the loudest 400 ms around -12 LUFS, true peak never above -1 dBFS.

Limits: this measures a render, not what a phone speaker does with it; nobody's ears are involved.
`DynamicsCompressorNode.reduction` is not usable offline, which is why limiter activity is inferred
from the bypass comparison instead.
