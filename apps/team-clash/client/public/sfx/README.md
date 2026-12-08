# Game SFX files

Drop real sound files here. The stage loads each one at startup. If a file is missing or can't be
decoded, that effect keeps the built-in Web Audio synth. Nothing breaks.

| File | Plays when |
|---|---|
| `push.mp3` | A viewer comments the team key (G/B) or likes. Pitch rises with the combo (0.95–1.15×) and is panned to the team's side. |
| `powerup.mp3` | A mid-size gift power-up fires (Super Beam). |
| `ultimate.mp3` | ULTIMATE CLASH (big gift). BGM is ducked while it plays. |
| `shield-up.mp3` | The last-stand shield comes up. |
| `shield-break.mp3` | The shield breaks. BGM is ducked while it plays. |
| `countdown.mp3` | Each 5-4-3-2-1 tick before a round. 3-2-1 are pitched up a semitone each. |
| `start.mp3` | FIGHT! / round start. |
| `victory.mp3` | Round won (victory screen). BGM is ducked while it plays. |

Keep files short, trimmed (no leading silence) and roughly at the same loudness.
After adding or replacing a file, reload the stage (OBS source / browser tab).
In Admin → Audio, the dot next to each Test button turns green when the real file is in use and amber when the synth is used.
