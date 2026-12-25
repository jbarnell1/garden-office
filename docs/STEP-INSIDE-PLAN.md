# Step inside: a plan for walking around the office

**Status: all six stages are built.** They were checked with simulated providers. [What changed on the way](#what-changed-on-the-way) lists where the result differs from this plan. [The guide](GUIDE.md#step-inside) describes how it works today.

Press **I** and the camera drops from the overhead view to standing height inside the office. You walk around, talk to people, get a coffee, pet the cat and take the lift. Press **Esc** twice to come back out to the view you left.

## What we already have

The office is already a Three.js world, built in metres, with full 3D people and furniture. The overhead view is only a camera choice. I put a camera at standing height in the current build to check:

- **It works without changing a single model.** Desks, faces, the espresso machine and the cat all hold up at arm's length.
- **There is no ceiling.** Looking up shows open sky.
- **The front and right sides are open.** The room was built to be looked into from there.
- **The sky has a visible vertical seam** behind you, where the overhead camera never points.
- **It's fast enough on this computer.** A frame took about 11 ms at 1213 × 945 on an RTX 4070 SUPER. One view drew about 1.5 million triangles in 483 draw calls. That leaves little room on a laptop with integrated graphics, so quality settings are part of the first stage.

So this is a new way to move through the existing office. There is no second world to build or keep in step.

| Already built | Used for |
| --- | --- |
| Furniture blocks and aisle checks in `blocking.js` | Stops you walking through desks |
| Floor heights in `levels.js` | Steps between the studio, gallery and lounge |
| Aisle routes in `blocking.js` | Click a spot and walk there, or be taken to someone |
| Object picking in `room-picking.js` | Knows you are facing the espresso machine, a person, the cat, the lift, the fire or the record player |
| Waiting requests in `studio.js` | "Someone needs you" |
| The conversation panel | Every real conversation and approval |
| The lift, terraces and terrace seats | Travelling between floors and sitting outside |

## Choices I'd make

These are my defaults. Change any of them when you approve.

1. **First person.** Rooms are about 12 metres across and full of furniture, so a camera behind your shoulder would keep hitting walls. You see your hand for the coffee cup and for petting the cat. A visible body can come later.
2. **I to step inside, E to use what you're facing.** Neither letter is a shortcut today.
3. **A light timber and glass roof, shown only while you're inside.** It casts no shadow, so the room keeps its light. The overhead view stays open.
4. **Folding glass doors, open to the terrace,** for the front. A glazed wall with the lift doorway closes the right side.
5. **No jumping, running out of breath, or getting hurt.** It's a calm place. Shift walks faster.
6. **The overhead view stays the default.** Stepping inside is always your choice, and nothing is only available inside.

## What it's like

**Going in.** The camera glides down over about a second and lands next to whoever you had selected, or at the lift door if nobody is selected. The normal toolbar fades out. With reduced motion on, it fades instead of flying.

**Walking.** WASD or the arrow keys, and the mouse to look. You move at a normal walking pace, slide along furniture instead of sticking to it, and step up and down smoothly. There is no head bob.

**Facing something.** One small label appears: **E · Talk to Maya**, **E · Make a coffee**, **E · Pet Marmalade**. If nothing is in reach, nothing shows.

**Talking.** Press E near someone. They look up, the camera settles in front of them and the usual conversation panel opens with the pointer free to type. Closing it puts you back on your feet in the same spot. Walking up to someone never starts a conversation, sends anything or uses any of your plan.

**Helping.** A person who needs you has an amber light you can see across the room. If they are out of view, a small amber arrow at the edge points to them. Press **N** to be taken straight to them, even on another floor. Press N again for the next person.

### The heads-up display

| Where | What |
| --- | --- |
| Center | A small dot. It grows into the action label when something is in reach. |
| Top left | Floor name and time of day |
| Top right | **2 need you · N**, only when someone does |
| Edge of the view | An amber arrow toward the nearest person waiting on this floor. For another floor it points to the lift and says which floor. |
| Above people | Name, state and **+4** for helpers. Only nearby people and anyone waiting. |
| Bottom | Two or three keys that apply right now. They fade after you've used them. |
| **G** | "Go to…" list of people and places, with search. Also the way around for anyone who doesn't want to walk. |
| **Esc** | Pause card: resume, comfort settings, keys, leave |

Tools such as the planning board, history, worktrees and Git changes keep their real panels. You open them from the object that stands for them, or from G. The display never tries to squeeze a diff into the corner of the screen.

### Things to do

| Object | What happens |
| --- | --- |
| Espresso machine | Your hand sets a cup, it pours, you carry it and sip. Put it down on any table. |
| Marmalade | Crouch and pet. She leans in and purrs if sound is on. She may walk off. |
| Sofa, terrace seats, meeting table | Sit and look around. Moving stands you up. |
| Record player, fire, pond, telescope | The same controls they have today |
| Food and water bowls | Fill them, as today |
| Planning board, landscape picture | Open their real panels |
| Empty desk | The existing invitation to start or bring in a conversation |
| Lift | Walk in and press up, down or the list of floors. A lamp shows which way someone is waiting. |
| Garden path | Walk down from the ground floor to the sign, letterbox and water |

Coffee, the cat and sitting are only for you. They never change what an agent is doing or claim anything about their work.

## Edge cases

### Safety and real work

| Case | What happens |
| --- | --- |
| You're holding E or Enter when an approval opens | Keys are ignored until released, and focus starts on the request text. An approval always takes a deliberate press on its own button. |
| Pressing N or arriving at someone | Opens the request to read. It never answers it. |
| The request was answered elsewhere while you were on the way | You still arrive. The label says it's been answered. |
| The request goes stale or the connection drops | Same wording and same blocked buttons as the normal panel. The display says **Reconnecting** and you can keep walking. |
| A helper needs approval | You're taken to its lead, who carries the request. |
| The person leaves while you're walking to them | You stop where you are and see "Maya has left". You're never moved to someone else instead. |
| Two people share a name or look | Everything uses the verified session, never the name or the face. |
| Someone waiting is in another project | The display shows a count for that office. Going there uses the normal office switch, with its usual checks. |
| You have an unsent draft | It stays with that conversation, as today. |

### Moving around

| Case | What happens |
| --- | --- |
| A person walks into you | They don't wait or detour, because that would misrepresent what they're doing. You're eased aside, and they fade slightly if they're very close. |
| Somebody sits down where you're standing, or furniture moves | You're moved to the nearest clear spot. |
| You get boxed in | After a second with no way out, the same rule frees you. |
| Edges, railings, water and upper terraces | Solid limits. You can't fall. |
| Low frame rate or a long pause | Movement is split into short steps, so you can't pass through a wall after a stall. |
| Sitting, then the seat is needed by someone | You stand up and step aside. |
| Very narrow or custom layouts | Tested with the same layouts the walking people use. If a spot can't be reached, G still takes you beside it. |
| Glass doors | The sliding doors already open for people. They open for you too. |

### The office changes while you're inside

| Case | What happens |
| --- | --- |
| People arrive or leave | They appear or go as they do now. You don't move. |
| Your floor closes because it emptied | You stay until you leave it. It closes once you've gone. |
| Floors are added or renumbered | You stay with the same floor, and its number updates. |
| Region, season, weather or time changes | Updates around you. If the terrace shape changes under you, you're moved to the nearest clear spot. |
| You switch office | Fade out, switch, and arrive at the lift in the new one. |
| The page reloads | You come back to the overhead view. Your position isn't saved. |

### Other modes

| Case | What happens |
| --- | --- |
| Standup or a replay starts | You're asked: watch from here or step out. Nothing takes the camera from you without asking. |
| Quiet view | Hides the display too, except a waiting request. |
| Changing the layout or decorating | Steps out first, then returns you to the same spot if it's still clear. |
| Find, settings or any panel | Pauses walking and frees the pointer. Closing it resumes. |
| All floors or the campus map | Leaves the walk. The campus is a map at a different scale, so it isn't walkable in this plan. |
| Headquarters | Its own stage, because its rooms use a separate visit system. |
| Guided demo and the public example | Works the same, with fictional people. |
| Desktop companion window | Too small to walk in. I is unavailable there. |

### Keyboard, mouse and window

| Case | What happens |
| --- | --- |
| W, A, S, F and other letters are shortcuts today | While you're inside, only the keys in the display work. They return when you leave. |
| Ctrl | Never used for movement. Ctrl+W would close the browser tab. |
| Esc | The browser uses the first Esc to release the mouse, so that always means pause. The second leaves. |
| Resuming right after Esc | Browsers briefly refuse to capture the mouse again. The pause card waits for a click and explains it. |
| The mouse can't be captured, or permission is refused | Drag to look instead. Everything else works. |
| Alt+Tab, or the window loses focus | Held keys are cleared and the walk pauses, so you don't come back walking into a wall. |
| Other keyboard layouts | Uses key position, and shows the letter printed on your keyboard when the browser can tell us. |
| Single-key shortcuts are turned off | I is off too. Step inside stays in the view menu. |
| Typing in any field | Movement keys type. |
| Trackpad | Drag to look, or click a spot to walk there. |
| Game controller | Sticks to move and look, one button to use. Unplugging it pauses. |
| Phone or tablet | Drag to look, tap a spot to walk there, tap a person to talk. An optional thumbstick. |

### Comfort and access

| Case | What happens |
| --- | --- |
| Motion sickness | Settings for field of view, turning in steps, and **Hop**, which fades between spots instead of gliding. No head bob, camera shake or blur. |
| Reduced motion is on | Hop and fades by default. Lift rides become a short fade. |
| Can't use a mouse | Arrow keys turn and walk. Tab moves between things you can use, and Enter uses them. |
| Can't hold keys down | An option to press once to walk and again to stop. |
| Screen reader | Announces where you are, what you're facing and who needs you. The existing people list stays the better route and the entry says so. |
| Low vision or color blindness | Waiting is shown with a shape and words as well as amber. Labels follow the text size setting. |
| Sound is off | Nothing depends on sound. |

### Drawing

| Case | What happens |
| --- | --- |
| Slower graphics | Starts at the sharpest setting that holds 45 frames a second, then lowers resolution, shadows and distant detail in that order. If it still can't, it offers to go back to the overhead view. |
| Battery and background | Draws at full rate only while you move. Idle uses today's lower rate, and a hidden window draws nothing. |
| The graphics context is lost | Returns to the overhead view when it recovers. |
| Standing very close to things | A nearer clipping distance and a minimum gap from walls and faces, so you never see inside a model. |
| Tricks made for the overhead camera | The fading tree and fading glass walls turn off while you're inside. |
| Labels for people behind you | Hidden. Today's labels assume everyone is in front of the camera. |
| Looking down from an upper terrace | Must show the storey and garden below, not empty space. |
| Only one floor is kept in memory | The next floor is prepared while you ride. If it isn't ready, the ride lasts a little longer. |

### Privacy and permissions

- Screens on desks stay illustrations. Walking past never shows real messages, code or file names.
- Your position and what you do inside stay in the page. Nothing is recorded or sent to a provider.
- The desktop app currently refuses mouse capture along with every other permission. Allow it for the main office window only. That changes `docs/ELECTRON-BUILD.md`, so its contract revision goes up and the private maintainer needs to see it.

## How it's built

A single hook in the scene lets another module own the camera. That is how I took the test pictures. The rest is separate modules with one job each:

| Module | Job |
| --- | --- |
| `walk-rules.js` | Pure movement, collision, floor height and "nearest clear spot". No drawing, fully unit tested. |
| `walk-session.js` | Which state you're in: walking, talking, seated, riding, paused or leaving. The only place that decides who owns the camera and keys. |
| `walk-input.js` | Keyboard, mouse, touch and controller turned into the same few intentions |
| `walk-focus.js` | What you're facing and can reach |
| `walk-hud.js` and `walk.css` | The display and pause card |
| `walk-shell.js` | Roof, front doors and side wall, built only when first needed |

It reads the office's existing state and calls the same functions the overhead view does. It gets no new way to message, approve or launch.

## Stages

Each stage is usable on its own and gets its own branch for you to try.

1. **Walk one floor.** Go in and out, walk the ground floor and terrace, collisions and steps, the roof and open sides, the sky seam, labels and quality settings.
   **Passes when** a scripted walk crosses every built-in layout in all six regions without entering an object or getting stuck, leaving restores the exact view you had, and it holds 60 frames a second here and 45 on an integrated-graphics laptop.
2. **Talk and help.** Conversations from inside, the display, N, the amber arrow, and the Go to list.
   **Passes when** a simulated person on another floor asks for approval and you reach, read and answer it from inside. A held key never answers a request. An answered, stale or departed request is reported correctly.
3. **Live in it.** Coffee, petting the cat, sitting, records, fire, bowls, boards and empty desks.
   **Passes when** every object you can use overhead can be used inside, and none of it changes an agent's reported state.
4. **Every floor and the garden.** Riding inside the lift, upper terraces, and the path down to the water.
   **Passes when** you can ride through a ten-floor office while people come and go, and look down from the top without seeing a gap.
5. **Everyone and everywhere.** Phone, controller, comfort settings, screen reader, and mouse capture in the desktop app.
   **Passes when** the walk from stage 2 can be completed by touch, by keyboard alone and with reduced motion, and the desktop permission check allows only the office window.
6. **Headquarters.** Maya's building, reception and the four department floors.
   **Passes when** you can walk in, meet Maya and leave back to your own office.

Conversations are tested with simulated providers. A live provider, a real phone and a Mac would each need a separate check with you.

## Risks

- **Speed on ordinary laptops** is the biggest unknown. I've only measured this one computer. Stage 1 measures it before anything is built on top.
- **The open sides need real design work.** Six regions have six styles of woodwork and roof.
- **It could pull attention from real work.** That's why requests stay visible from anywhere and N always takes you there.

## What changed on the way

**Added**

- Proper hands, with a choice of skin tone on the pause card.
- A landing stage at the end of the garden path. The boat to Headquarters leaves from it.
- A lift you walk into, with buttons that work. Quick presses add up, and opposite ones cancel out.
- A ceiling wherever there is a floor above, in each landscape's own style. Only the top floor has the glass roof.
- **B**, which returns you to where you stood before **N** or **G** took you somewhere.
- A figure at the entrance for anyone who hasn't been inside. It goes away after the first visit.

**Different**

- You only ride the lift from inside or at its door. **G** and **N** fade to another floor instead.
- If your floor closes, you're moved to one that's still open.
- Starting a standup steps you out. A standup or illustration that would start by itself waits until you leave. Stepping back in ends an illustration at once.
- Requests in other projects aren't counted in the display.
- Hopping and stepped turns both start on with reduced motion.
- There is no text size setting in the app, so labels follow browser zoom.
- A controller can take you to a request but can't answer it.
- The Observatory has no roof, because the telescope needs the sky.

**Not tried yet**

- A live provider, a real phone, a real controller or a Mac.
- A laptop with integrated graphics. The 45 frames a second in stage 1 is unproven.
- Mouse capture in the desktop window. The permission rule is unit tested, but no real pointer was captured.

## Left out for now

Walking the campus map, VR headsets, a visible body for you, other people joining your office, and speaking aloud to agents from inside.
