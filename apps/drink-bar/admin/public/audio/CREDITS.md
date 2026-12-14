# Background music credits

All tracks by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0
<https://creativecommons.org/licenses/by/4.0/>

| File | Title |
|---|---|
| cafe-bgm.mp3 | Jingle Bells |
| noel-2.mp3 | Up on a Housetop |
| noel-3.mp3 | Deck the Halls B |
| noel-4.mp3 | Dance of the Sugar Plum Fairy |
| noel-angels.mp3 | Angels We Have Heard |
| cafe-bossa-antigua.mp3 | Bossa Antigua |
| cafe-carefree.mp3 | Carefree |
| cafe-easy-lemon.mp3 | Easy Lemon |
| cafe-lobby-time.mp3 | Lobby Time |
| cafe-local-forecast.mp3 | Local Forecast - Elevator |
| cafe-hep-cats.mp3 | Hep Cats |
| cafe-wallpaper.mp3 | Wallpaper |
| cafe-fluffing-a-duck.mp3 | Fluffing a Duck |
| cafe-monkeys-spinning.mp3 | Monkeys Spinning Monkeys |

Attribution line for the stream description:

> Music: "Jingle Bells", "Up on a Housetop", "Deck the Halls B", "Dance of the Sugar Plum Fairy",
> "Angels We Have Heard", "Bossa Antigua", "Carefree", "Easy Lemon", "Lobby Time", "Local Forecast - Elevator",
> "Hep Cats", "Wallpaper", "Fluffing a Duck", "Monkeys Spinning Monkeys", "Kick Shock", "Pinball Spring 160" — Kevin MacLeod
> (incompetech.com), licensed under CC BY 4.0

# Cute K-pop background music (Pixabay)

Free under the Pixabay Content License (<https://pixabay.com/service/license-summary/>): commercial use allowed,
no attribution required. None of these is "Content ID Registered" on Pixabay (checked 2026-12-01), so a live
stream should not get automatic copyright claims for them. Tracks marked AI were flagged "AI generated" by Pixabay.
Each file was loudness-normalized to about -17 LUFS to match the other tracks.

| File | Title | Artist | Pixabay page |
|---|---|---|---|
| kpop-cute-lofi.mp3 | Cute Lofi | Kulakovka | <https://pixabay.com/music/beats-cute-lofi-614893/> |
| kpop-bubble-lights.mp3 | Bubble Lights (AI) | Turning_Pages | <https://pixabay.com/music/pop-bubble-lights-432963/> |
| kpop-peach-arcade.mp3 | Peach Arcade (AI) | Turning_Pages | <https://pixabay.com/music/pop-peach-arcade-432951/> |
| kpop-peach-lines.mp3 | Peach Lines (AI) | Turning_Pages | <https://pixabay.com/music/pop-peach-lines-432958/> |
| kpop-candy-highways.mp3 | Candy Highways (AI) | Turning_Pages | <https://pixabay.com/music/pop-candy-highways-432947/> |
| kpop-seoul-skyline.mp3 | Seoul Skyline – Lofi K-pop Beats | Ultrafi | <https://pixabay.com/music/funk-seoul-skyline-lofi-k-pop-beats-for-focus-amp-study-476583/> |
| kpop-sweet-escape.mp3 | Sweet Escape – K-pop Music | kontraa | <https://pixabay.com/music/upbeat-sweet-escape-k-pop-music-239117/> |

# Dance music

All 6 active dances bundle royalty-free, non-Content-ID cuts in `apps/drink-bar/shared/audio/dance-<style>.mp3`
(loudness-normalized to ~-15.7 LUFS and cut to start on a strong downbeat). The built-in synth tracks in
`shared/soundEngine.ts` remain as fallback if a file is missing; highlight SFX in `shared/danceSfxSynth.ts`
still layer lightly on top of the music.

| File | Dance (gift) | Track | Artist | License | Source |
|---|---|---|---|---|---|
| `shared/audio/dance-heart_sway.mp3` | Bắn Tim (Rose) | Synesthesia (140 BPM) | Bobjt | CC0 (Public Domain) | <https://opengameart.org/content/synesthesia> |
| `shared/audio/dance-hay_hay.mp3` | Cổ Động Vui (TikTok) | Cheerleader's Manual (128 BPM) | statusq | CC0 (Public Domain) | <https://archive.org/details/freepd> |
| `shared/audio/dance-lang_la.mp3` | Ảo Thuật Ninja (GG) | Kick Shock (138 BPM) | Kevin MacLeod | CC BY 4.0 | <https://incompetech.com/music/royalty-free/music.html> |
| `shared/audio/dance-apt.mp3` | Tháp Tay Funky (Ice Cream Cone) | Wednesday Night [Funk Fusion] (140 BPM) | Pro Sensory | CC0 (Public Domain) | <https://opengameart.org/content/wednesday-night-funk-fusion> |
| `shared/audio/dance-cuoi_ngua.mp3` | Vũ Điệu Cao Bồi (Finger Heart) | Espelhar - LOUD Melodic EDM (140 BPM) | fupi | CC0 (Public Domain) | <https://opengameart.org/content/espelhar-loud-melodic-edm> |
| `shared/audio/dance-super_spin.mp3` | Ngôi Sao Sân Khấu (Drip Brewing) | Pinball Spring 160 (160 BPM) | Kevin MacLeod | CC BY 4.0 | <https://incompetech.com/music/royalty-free/music.html> |

Parked dances (code kept, not on the board): `dance-meo_meo.mp3`, `dance-rua_tay.mp3`, `dance-groove_wave.mp3`,
`dance-chat_thit.mp3`, `dance-tinh_tang.mp3`, `dance-party_hype.mp3`.

The original songs of these trends are copyrighted and Content ID registered; so are "soundalike" covers
(for example the many "Blue Bird" / "Idol" instrumentals). Do not use them on the live.

## Optional alternative replacements (Pixabay, not downloaded)

Free under the Pixabay Content License and not "Content ID Registered" (checked 2026-12-02). Download the mp3
by hand if you ever want to swap a track, cut it to the dance length, save it under `shared/audio/dance-<style>.mp3`,
re-measure `bpm` / `musicStartSec` / `loopEndSec` with `scripts/analyze-audio.py`, and update this file.
Recheck the Content ID label on the page before using a track: authors can change it.

| File name | Title | Artist | Pixabay page |
|---|---|---|---|
| dance-heart_sway.mp3 | korean k-pop ringtone | meowmusic | <https://pixabay.com/music/dance-korean-k-pop-ringtone-no-copyright-589090/> |
| dance-hay_hay.mp3 | The GOAT Returns | NickPanek | <https://pixabay.com/music/big-band-the-goat-returns-energetic-brass-band-sports-anthem-286616/> |
| dance-lang_la.mp3 | Tokyo Taiko Beats (30 sec edit) | kaazoom | <https://pixabay.com/music/upbeat-tokyo-taiko-beats-30-sec-edit-japanese-fusion-dance-music-392337/> |
| dance-apt.mp3 | Energetic Pop Punk Grunge Instrumental | NickPanek | <https://pixabay.com/music/punk-energetic-pop-punk-grunge-instrumental-306563/> |
| dance-cuoi_ngua.mp3 | Bingle Bingle – Korean Club Music | kontraa | <https://pixabay.com/music/pop-bingle-bingle-korean-club-music-423884/> |
| dance-super_spin.mp3 | Anime intro – Lets get started | TheBoysBeats | <https://pixabay.com/music/pop-anime-intro-lets-get-started-happy-290534/> |

# Character sound effects

`sfx-ready-bell.mp3`, `sfx-yawn.mp3` and `sfx-startled.mp3` (an anime-style "!" cue) are synthesized in-house by
`apps/drink-bar/scripts/render-sfx.mjs` (no third-party recordings, no attribution needed). Re-render with
`node apps/drink-bar/scripts/render-sfx.mjs`. To use a real recording instead, replace the file under the same
name (mp3); if you do, add its source and license here.

# Gift reward stings (Mixkit real audio)

`shared/audio/stinger-*.mp3` now use real royalty-free recordings from Mixkit (<https://mixkit.co/free-sound-effects/>,
Mixkit Sound Effects Free License — commercial & livestream use allowed, no attribution required),
loudness-normalized to `-14 LUFS` stereo `192 kbps` with `ffmpeg` (no custom synthesis/mixing).

| File | Mixkit Title | ID | Duration | Hit | Source URL |
|---|---|---|---|---|---|
| `shared/audio/stinger-sparkle.mp3` | Gold coin prize | 1999 | 1.96 s | 186 ms | <https://assets.mixkit.co/active_storage/sfx/1999/1999-preview.mp3> |
| `shared/audio/stinger-golden.mp3` | Fantasy game success notification | 270 | 3.00 s | 46 ms | <https://assets.mixkit.co/active_storage/sfx/270/270-preview.mp3> |
| `shared/audio/stinger-party.mp3` | Magic festive melody | 2986 | 4.02 s | 58 ms | <https://assets.mixkit.co/active_storage/sfx/2986/2986-preview.mp3> |
| `shared/audio/stinger-crown.mp3` | Orchestra triumphant trumpets | 2285 | 4.73 s | 720 ms | <https://assets.mixkit.co/active_storage/sfx/2285/2285-preview.mp3> |
| `shared/audio/stinger-galaxy.mp3` | Epic orchestra transition | 2290 | 7.12 s | 46 ms | <https://assets.mixkit.co/active_storage/sfx/2290/2290-preview.mp3> |
| `shared/audio/stinger-legend.mp3` | Medieval show fanfare announcement | 226 | 8.33 s | 186 ms | <https://assets.mixkit.co/active_storage/sfx/226/226-preview.mp3> |

Optional alternative Mixkit previews (if you ever want to swap a tier): `871` (Fairy magic sparkle),
`866` (Fairy arcade sparkle), `600` (Achievement bell), `1992` (Coin win notification),
`2988` (Christmas reveal tones), `531` (Birthday crowd party cheer), `2293` (Trumpet fanfare).

Warning: running `node apps/drink-bar/scripts/render-stingers.mjs` will OVERWRITE the Mixkit MP3 files above
with the synthesized fallback versions.

`scripts/render-dance-idol.mjs` keeps an in-house synth alternative for `super_spin` (160 BPM, 48 beats = 18 s,
section A for the idol act, kawaii section B for the aegyo act). Running it OVERWRITES `shared/audio/dance-super_spin.mp3`;
if you switch back to it, set `super_spin` in `shared/danceCatalog.ts` to `routineBeats: 48`, `musicStartSec: 0`,
`loopStartSec: 0`, `loopEndSec: 18`, and `musicGain: 1`.
