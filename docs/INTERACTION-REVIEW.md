# Interaction review · Headquarters and the office

This is a design review of the working product. Scores are my judgment from task walkthroughs in Edge at 1280 × 720 and 390 × 844. I haven’t tested these judgments with users. The reference experience is the project office. Select a person, keep the room visible, ask one question, and return to the same place.

| Task | Before | Now | What changed or still gets in the way |
| --- | ---: | ---: | --- |
| Find a building and return | 6 | 8 | Campus and HQ share the same Office exit. The campus miniature shows the four floors. Entering HQ from the building overview preserves that overview. Separate hosted project examples still load fresh scenes. |
| Change floors | 5 | 9 | The lift targets stay put. A floor stays under your camera angle and the arched windows below it communicate height. The first visit to a complex room still costs more than a repeat. |
| Talk to the host | 5 | 9 | One tap on Maya or her desk opens reception beside the same scene. Previously the first tap changed framing and a second action opened a different view. The host card offers the same action at small sizes. |
| Find context without opening a menu | 6 | 8 | Objects now share the project office’s hover cues. The telescope, bowls and lift work directly. Touch needs a visible alternative when an action matters for work. |
| Plan a task and check progress | 6 | 8 | A roster and handoffs now stay beside Maya. An intake reply can become editable reference text. Provider setup and deep delivery reviews still interrupt the room. |
| Resume a working day | — | 7 | A saved draft and last assignment summary help after a restart. Each requires a deliberate return. External terminal sessions remain observational. |
| Follow a visitor | — | 8 | On laptop and phone the table, name tag and an accessible action share the same destination. Only one person visits at a time. |
| Read an animal’s movement | 6 | 8 | The standing silhouette, weight shift and paw placement are clearer. The exit from the bowls has room for a turn. Check the animation in motion as well as in individual frames. |

**Overall judgment · 8/10**, up from about 6/10. The greatest remaining friction is configuring a work source outside the office and returning to the right conversation after a provider interruption. The operator connector needs a real workplace trial before simplifying setup. Keep final permission and scope checks explicit.

## How to judge another change

1. Start in an office, change the orbit, visit HQ, and return. Repeat from Building. The camera and floor should make sense without using Reset.
2. From Reception, change floors quickly, reverse direction, then use the keyboard. The last requested stop wins. No old room or name tag should hang over the new one.
3. Select a host or object once. The first screen should answer the immediate question. Keep evidence and advanced settings available on demand.
4. On a phone, inspect the first action before scrolling. Test reduced motion and keyboard navigation. Keep the room in view while reading.
5. Rehearse the fictional morning. Compare the three-person and four-person plans. A staffing suggestion must never appear as an already running teammate.
6. With simulated local providers, return from feedback to the active team. Verify that reading, travel and feedback send no messages.

## Lift timing

An offline Edge check at 1280 × 720 started at Reception, waited 2.8 seconds, then visited Planning, People, Observatory, People, Planning, Reception, Observatory and Reception. The script clicked each stop and timed the browser animation frame following the first frame with the new current-floor marker. It allowed 640 ms between samples. The median fell from about 451 ms to 16 ms. The slowest new sample took 201 ms on the first visit to People. This measures when a new room can begin to appear. The visible glide takes another 355 ms with motion enabled. Device speed, first-load work and graphics hardware matter.

See the [HQ guide](HEADQUARTERS.md), [architecture](ARCHITECTURE.md#visiting-headquarters) and [studio walkthrough](../scripts/check-studio.mjs).
