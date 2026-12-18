# Music in the garden

[Visit the turntable](https://jbarnell1.github.io/garden-office/#listen). In the office, click the record player on the cabinet below the framed landscape, or press **R**. Use the power button on the left. Pick a sleeve to change records. **Tap the selected sleeve again** to flip between sides A and B. You can also choose a sleeve in silence and press power later.

[![The walnut turntable with three illustrated sleeves for the forest, courtyard and harbor](screenshots/turntable.webp)](https://jbarnell1.github.io/garden-office/#listen)

| Region | Piece | What to listen for |
| --- | --- | --- |
| Cascadia | [Cedar Shade](https://jbarnell1.github.io/garden-office/#listen=cascadia) · 72 bpm | Brushed snare on beats two and four, a soft bass drum and electric piano through the rain. |
| SoCal | [Courtyard Air](https://jbarnell1.github.io/garden-office/#listen=socal) · 86 bpm | A shaker alternates quick and slow strokes between the nylon guitar chords. |
| New England | [Glass Floats](https://jbarnell1.github.io/garden-office/#listen=atlantic) · 78 bpm | A low drum, a brush and a soft shaker keep time in three under the felt piano. |
| Kyoto | [Maple Shadows](https://jbarnell1.github.io/garden-office/#listen=kyoto) · 68 bpm | Spaced plucks and felt keys over a soft five-note pattern. |
| Venice | [Across the Lagoon](https://jbarnell1.github.io/garden-office/#listen=venice) · 81 bpm | A rocking three-beat figure on nylon strings and reeds. |
| Cape Town | [Cape Light](https://jbarnell1.github.io/garden-office/#listen=cape) · 88 bpm | Offbeat guitar and a bass line that moves between the beats. |

### Side B

| Sleeve | Piece | What to listen for |
| --- | --- | --- |
| Cascadia | After the Rain · 69 bpm | A descending bass line leaves room for the electric piano to answer. |
| SoCal | Apricot Shade · 82 bpm | A muted guitar picks out the notes above a quiet shaker. |
| New England | Porch Light · 75 bpm | A felt piano settles into a slow three-beat sway. |
| Kyoto | Paper Lanterns · 63 bpm | Felt keys answer a low plucked phrase. |
| Venice | Last Vaporetto · 76 bpm | A slower pulse with piano taking the reed part. |
| Cape Town | False Bay · 82 bpm | Soft reed chords and gently syncopated guitar. |

These are original instrumental pieces. The timbres, including the piano and guitar, are synthesized locally. No samples to download, streaming service, microphone access or account. Garden Office starts silent.

[How did the turntable get here?](https://jbarnell1.github.io/garden-office/#inside=records) Follow the three desks behind this change, then try the player. The short replay uses fictional people and links to the change in the public repository.

## Mix it for the task

- **Setting the level.** Drag the brass dial up or down for music volume. Click it for separate music and landscape sliders. Try leaving a little rain in the mix. Set Landscape to 0% for music alone.
- **Visiting another coast.** The six song links open their matching rooms for one visit. Three sleeves sit on the cabinet at a time. Click the brass dial and use **Record** to reach the whole collection. Your saved room stays as you left it. Changing a sleeve only changes the record. Click the dial and check **Follow region** to let the landscape choose the music again.
- **Using the keyboard.** Press **R**, then **Tab** to reach power, each sleeve and the dial. Use **Enter** or **Space** to choose. Arrow keys turn the dial. **Esc** closes the mixer or takes you back to the office.
- **Reading unfamiliar code.** Press **M** in the office to silence the player, or use the menu under the clock. Choose **Listen** under Weather for the landscape alone. If you start with the weather, turning the record player off leaves it playing. Local agent chimes have [their own settings](GUIDE.md#set-a-quiet-routine).
- **Moving to another tab.** Playback normally pauses when you hide the office. While music is on, you can choose **Keep playing in other tabs**. This keeps the whole mix going. Your browser or OS can still suspend playback. Turning off the record player or muting the mix clears that permission. A fresh visit always starts silent.
- **In the desktop app.** The option reads **Keep playing when hidden**. Use **Mute player** in the sprout menu to silence the mix without bringing the office forward. A system lock, sleep or Mac user switch stops the player when the app receives the event. Returning to your desk never starts it for you.

## Design notes

[Brain.fm describes](https://www.brain.fm/science) taking attention-grabbing features out of a mix. Here that means no vocals, drum fills, sudden drops or solos. The pulse stays steady while the harmony moves. Nothing in a session changes the music. A failing check won't turn up the tempo.

Preference and the kind of work matter. In [Kiss and Linnell’s sustained attention study](https://link.springer.com/article/10.1007/s00426-020-01400-6), people listening to music they preferred reported more time on task during a simple exercise. A [review of 95 studies](https://journals.sagepub.com/doi/full/10.1177/20592043221134392) found mixed results across tasks, with particular risks of distraction during difficult work and with lyrics. That’s why silence is the starting point and every track is optional.

The [study of rapid amplitude modulation](https://www.nature.com/articles/s42003-024-07026-3) reports differences across listeners. Its [corrected disclosures](https://www.nature.com/articles/s42003-026-10015-3) include ties to Brain.fm. Garden Office does not reproduce that technique or claim to induce flow.

## For contributors

[The score](../public/score.js) combines three harmonic paths with four accompaniment patterns. They line up after 192 bars, about 7 to 12 minutes depending on the piece. Each section meets at the same turnaround. [The player](../public/turntable.js) makes a small bank of tones once per listening session and schedules a few seconds ahead against the Web Audio clock. With background playback enabled, the player uses [note endings](https://developer.mozilla.org/en-US/docs/Web/API/AudioScheduledSourceNode/ended_event) to queue the next measure when a [hidden window delays timers](https://developer.chrome.com/blog/timer-throttling-in-chrome-88/). [Window sounds](../public/window-sounds.js) share the context with the player.

Run `node --test test/score.test.mjs test/record-clock.test.mjs test/window-sounds.test.mjs test/record-session.test.mjs test/stereo.test.mjs` for timing, range and lifecycle checks. The [studio walkthrough](../scripts/check-studio.mjs) also renders weather, music and combined mixes into memory to check both stereo channels. Listen through the transition between verses and try switching regions rapidly before shipping a change.
