# Audio licensing — Workstation 98

Some sounds are openly licensed recordings and the rest are generated at runtime
by `src/lib/audio.ts` ([ADR-017 §4](../../docs/decisions/ADR-017-recorded-sounds-headphones-and-always-3d.md)).
None of them is a Microsoft sound (ADR-012 §10).

## Recordings

Cut from the originals by `scripts/build-sounds.mjs` (`npm run sounds`): trimmed,
faded, mixed to mono and levelled; the cats and the chair are also cleaned of background noise.
Retrieved by 2026-12-23. The visitor-facing credits are `src/lib/sounds.ts`, shown on
`/how-i-built/#sound-credits`.

| File | Source | Author | Licence |
|---|---|---|---|
| `key-1.wav` | [Keyboard_Tactile_8](https://freesound.org/people/StavSounds/sounds/766639/) | StavSounds | CC0 1.0 |
| `key-2.wav` | [Computer Keyboard - single key - type 6 - space bar.wav](https://freesound.org/people/yottasounds/sounds/380144/) | yottasounds | CC0 1.0 |
| `key-3.wav` | [Laptopkeyboard_Type_4_Click](https://freesound.org/people/hanasmusic/sounds/841435/) | hanasmusic | CC0 1.0 |
| `key-4.wav` | [Keyboard Key](https://freesound.org/people/cb9382/sounds/867745/) | cb9382 | CC0 1.0 |
| `click-1.wav` to `click-4.wav`, `release-1.wav` to `release-4.wav` | [MouseButtonRight.wav](https://freesound.org/people/firefreak/sounds/45646/) | firefreak | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| `double.wav`, `double-release.wav` | [Double click on computer mouse](https://freesound.org/people/Ralph0o7/sounds/690301/) | Ralph0o7 | CC0 1.0 |
| `power.wav`, `drive.mp3` | [HardDriveSpinup.ogg](https://freesound.org/people/Danwardvs/sounds/432147/) | Danwardvs | CC0 1.0 |
| `step-1.mp3` to `step-6.mp3` | [Footsteps on hollow wood](https://freesound.org/people/florianreichelt/sounds/459970/) | florianreichelt | CC0 1.0 |
| `chair.mp3` | [Rolling chair (SoundAction 235)](https://freesound.org/people/alexarje/sounds/863213/) | alexarje | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `door.mp3` | [door opening 1.mp3](https://freesound.org/people/Bowen707/sounds/418215/) | Bowen707 | CC0 1.0 |
| `lamp.wav` | [Floor Lamp Switch](https://freesound.org/people/Filmscore/sounds/828773/) | Filmscore | CC0 1.0 |
| `cat-1.mp3`, `cat-2.mp3` | [01 Cat Miauing](https://freesound.org/people/aminut/sounds/177615/) | aminut | CC0 1.0 |
| `track.mp3` | [Pixabay music 289729](https://pixabay.com/music/metal-metallica-289729/), labelled AI generated | Metalica_Senthil | [Pixabay Content License](https://pixabay.com/service/license-summary/) |

`track.mp3` is a two-minute excerpt, because that licence forbids handing the track
out on its own. The band and record named on the site are invented (ADR-017 §6).

CC0, CC BY and the Pixabay licence are accepted. NonCommercial is not.

## Generated

All in `src/lib/audio.ts`; none is a recording or a
transcription of any Microsoft sound.

### Tier 1 (§6.1) — never shed

| Sound | Bus | Synthesis |
|---|---|---|
| Degauss thunk | machine | Triangle 92→38 Hz pitch drop + low-passed noise |
| BIOS beep | machine | Square 1046 Hz, ~100 ms |
| Startup chime | machine | **Original composition** — F4–A4–C5–G5 on FM bells |
| UI click (if the recording is missing) | ui | Band-passed noise burst, ~14 ms |
| Window open / close (from the keyboard; a mouse has its click) | ui | Triangle glide up / down |
| Error ding | ui | Two FM bells, 880 → 659 Hz |
| Shutdown | machine | Three FM bells descending, C5–G4–C4 |
| CRT hum bed | room | 60 Hz + 120 Hz sines + low-passed noise, looped |

### Tier 2/3 (§6.2) — sheddable garnish

These sit on the `texture` and `music` buses, which 7.2's watchdog drops
before touching anything above.

| Sound | Bus | Synthesis |
|---|---|---|
| Key clack (if the recording is missing) | texture | Triangle knock 150→70 Hz + band-passed switch click |
| Lamp switch (if the recording is missing) | ui | Band-passed noise tick + short triangle knock |
| Drive seek chatter (if the recording is missing) | texture | 2–4 band-passed noise bursts, seeded spacing |
| Dusk fan bed | texture | Looped noise through a 190 Hz low-pass |
| Egg stinger (awaits 8.x) | machine | Three FM bells rising, D6–G6–C7 |

The startup chime is an original composition written for this project. It is intended to evoke the
era's optimism, not to resemble any particular product's chime.

Noise sources are seeded (`mulberry32`), so the texture is identical on
every run — deterministic for QA and consistent with the repo's
no-`Math.random` convention.

## Adding a sound

Add it to the list in `scripts/build-sounds.mjs`, a row above, and a credit in
`src/lib/sounds.ts`. A file in this directory without a row is a bug.

## Payload

27 clips, about 330 KB, and the track, 1.4 MB and streamed; all requested only after the power press or Skip intro.
