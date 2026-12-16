# Music in the garden

[Open the listening room](https://jbarnell1.github.io/garden-office/#listen) and choose **Listen**. Start with a little rain. Under **Music**, choose **Follow region** and visit each coast. If one piece feels right, choose it by name to take it with you.

| Region | Piece | What to listen for |
| --- | --- | --- |
| Cascadia | **Cedar Shade** · 72 bpm | Electric piano comes in just behind the bass. A quiet upper voice answers through the rain. |
| SoCal | **Courtyard Air** · 86 bpm | Muted nylon strings, a light offbeat brush and a bass line that steps around the Pacific surf. |
| New England | **Glass Floats** · 78 bpm | Felt piano in a slow three, rocking against the longer swell of the Atlantic. |

These are original instrumental pieces. The timbres, including the piano and guitar, are synthesized locally. No samples to download, streaming service, microphone access or account. Garden Office starts silent.

## Mix it for the task

- **Working through a queue.** Try a track at its starting level with the window open a little. The two sliders are independent. Bring the landscape to zero for music alone.
- **Reading unfamiliar code.** Choose **Off** under Music for just the weather, or **Mute** for silence. The clock takes you back to these controls. Local agent chimes have [their own settings](GUIDE.md#set-a-quiet-routine).
- **Moving to another tab.** Playback normally pauses when you hide the office. While music is on, you can choose **Keep playing in other tabs**. This keeps the whole mix going. Your browser or OS can still suspend playback. Choosing Off or Mute clears that permission. A fresh visit always starts silent.
- **In the desktop app.** The option reads **Keep playing when hidden**. Use **Mute player** in the sprout menu to silence the mix without bringing the office forward. A system lock, sleep or Mac user switch stops the player when the app receives the event. Returning to your desk never starts it for you.

## Design notes

[Brain.fm describes](https://www.brain.fm/science) taking attention-grabbing features out of a mix. Here that means no vocals, drum fills, sudden drops or solos. The pulse stays steady while the harmony moves. Nothing in a session changes the music. A failing check won't turn up the tempo.

Preference and the kind of work matter. In [Kiss and Linnell’s sustained attention study](https://link.springer.com/article/10.1007/s00426-020-01400-6), people listening to music they preferred reported more time on task during a simple exercise. A [review of 95 studies](https://journals.sagepub.com/doi/full/10.1177/20592043221134392) found mixed results across tasks, with particular risks of distraction during difficult work and with lyrics. That’s why silence is the starting point and every track is optional.

The [study of rapid amplitude modulation](https://www.nature.com/articles/s42003-024-07026-3) reports differences across listeners. Its [corrected disclosures](https://www.nature.com/articles/s42003-026-10015-3) include ties to Brain.fm. Garden Office does not reproduce that technique or claim to induce flow.

## For contributors

[The score](../public/score.js) combines three harmonic paths with four accompaniment patterns. They line up after 192 bars, about 7½ to 10⅔ minutes depending on the piece. Each section meets at the same turnaround. [The player](../public/turntable.js) makes a small bank of tones once per listening session and schedules a few seconds ahead against the Web Audio clock. [Window sounds](../public/window-sounds.js) share the context with the player.

Run `node --test test/score.test.mjs test/window-sounds.test.mjs` for timing, range and lifecycle checks. The [studio walkthrough](../scripts/check-studio.mjs) also renders weather, music and combined mixes into memory to check both stereo channels. Listen through the transition between verses and try switching regions rapidly before shipping a change.
