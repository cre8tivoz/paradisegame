# Paradise Lodge Rescue Plan

- **Project:** `paradise-lodge-25d` v0.1.0
- **Target:** One complete, playable Scene 1
- **Status:** Finished history. This was the first Chapter 1 plan. See `DEV_NOTES.md` for where the game is now.

This plan rescues the current game. It does not replace it.

The game already has a strong world, case logic, dialogue, and audio. Most of those parts are disconnected. The rescue joins them, fixes the broken foundations, and proves that a player can finish Scene 1 from start to end.

The plan is based on a review of the source files. No build, app, or test was run during the review. Phase 0 checks the baseline before work starts.

---

## 1. Outcome

### 1.1 Target experience

A player can:

1. Start on the street and walk into The Paradise Lodge.
2. Talk to Rosie at reception.
3. Climb the main stairs and enter Room 1A.
4. Look at and examine all six clues in Room 1A.
5. Walk out to the verandah and notice the external stairs.
6. Talk to Rosie in the parlour and hear about the 2am bang.
7. Examine and tag the diary. Moretti bags it.
8. Go down the external stairs to the yard and do the same with the hammer.
9. Talk to Moretti and complete the Scene 1 theory.
10. See the ending fade and have the completed scene saved.

The finished build must have no missing-asset errors, no dead ends, and no hard-coded test results.

### 1.2 Scope

**In scope**

- Build the missing Room 1A with existing kit pieces and textures.
- Join Room 1A, the lodge, the verandah, and the yard into one world.
- Use the existing walkable floors and collision solver for Miller.
- Use the existing sprite sheets for Rosie and Moretti.
- Connect the existing evidence, notebook, dialogue, gates, save, scene, and audio systems.
- Add clear look, examine, tag, talk, and notebook controls for mouse, keyboard, and touch.
- Add subtle motion for dialogue, buttons, the title card, and the ending fade.
- Add real diagnostics and test hooks.
- Fix the current tests and add one full Scene 1 playthrough test.

**Out of scope**

- Scene 2 or any later scene.
- New 3D models or Blender work.
- New sprites or textures.
- New story copy, dialogue, evidence, gates, or characters. Reuse the existing scenery look lines where they exist.
- New gameplay systems, fail states, objective lists, maps, or quest markers.
- A general navigation rewrite.
- Deployment or publishing.

### 1.3 Rules to keep

- The story, evidence IDs, gate IDs, dialogue graphs, and dialogue copy stay as they are.
- Evidence files only when Miller examines a thing. A look never files evidence.
- Only Moretti bags items. Miller examines and tags them first.
- Gates do not lock the world. They only record progress and decide what Moretti says at the end.
- There is no objective checklist in the notebook. Moretti is the only guide.
- Do not reveal names or facts that belong to later scenes. The theory dialogue stops where the Scene 1 evidence stops.
- Continuous world motion stays in the Three.js update loop.
- CSS handles dialogue and button motion.
- GSAP handles only the opening title card and the ending fade.

---

## 2. What the audit found

### 2.1 What already works

The codebase has reusable parts:

- `src/world/lodge.ts`, `src/world/verandah.ts`, and `src/world/yard.ts` build most of the physical world with kit geometry.
- `src/world/kit.ts` and `src/materials/*` provide shared geometry, materials, textures, and palette values.
- `src/world/collision.ts` has a working box collision solver with floors, solids, step height, and surface types.
- `src/sprites/billboard.ts` loads the existing Miller, Rosie, and Moretti sprite views.
- `src/case/evidence.ts`, `src/case/casefile.ts`, `src/case/notebook.ts`, and `src/case/gates.ts` define all eight clues, the case file, the notebook, and all eight gates.
- `src/dialogue/graphs/*` contains the complete reception, parlour, bagging, standby, and theory conversations.
- `src/dialogue/runner.ts` and `panel.ts` run linear lines, choices, and keyboard input.
- `src/audio/*` has the mixer, ambience zones, footsteps, and foley. It needs to be connected.
- `src/core/save.ts`, `src/core/scene.ts`, `src/ui/title-card.ts`, and `src/ui/hud.ts` exist but are not fully used.
- `src/systems/iso-camera.ts` supports orbit and zoom.
- `src/systems/cutaway.ts` can hide ceilings and camera-facing walls.

The main problem is not missing gameplay code. The problem is that the active `Game` and `main` files use only a small part of the code, and several foundations are wrong.

### 2.2 What blocks play

| Ref | Finding | Effect | Main files |
| --- | --- | --- | --- |
| R1 | Room 1A has no source module. The verandah and yard are never built or imported. | Most of Scene 1 is unreachable. Six of eight clues do not exist in the world. | `src/game/Game.ts`, `src/world/room1a.ts` (missing), `src/world/verandah.ts`, `src/world/yard.ts` |
| R2 | `Game` creates a second `Stage` floor over the whole lodge area and moves lodge props into the stage group. | The floor covers the road and existing floors. Props leave the cutaway root. The scene has duplicate or wrong surfaces. | `src/game/Game.ts`, `src/world/stage.ts` |
| R3 | `Player` uses a flat `y = 0` and one rectangle of bounds. It never uses `BoxCollisionSolver` or the lodge floors. | Miller walks through walls and furniture. He cannot use the stairs or reach the first floor. | `src/player/player.ts`, `src/world/collision.ts`, `src/world/lodge.ts` |
| R4 | `Billboard` centers the sprite at the root height. The shadow sits below the root. | Characters are half below the floor and their shadows are under it. | `src/sprites/billboard.ts`, `src/game/Game.ts` |
| R5 | Picking is not recursive, most props are groups at the origin, a click fires after a camera drag, and `onPropClicked` stops movement at once and files evidence before Miller arrives. | Only Rosie can be clicked. Other props miss or use the wrong distance. Dragging the camera also moves Miller. | `src/game/Game.ts`, `src/systems/iso-camera.ts`, `src/world/lodge.ts` |
| R6 | `lodge.update` is never called. | The neon sign never flickers and the police tape never lifts. | `src/game/Game.ts`, `src/world/lodge.ts` |
| R7 | The gate tracker, Rosie stations, Moretti, bagging graphs, exit graphs, scene manager, save, and audio are not connected. Only the reception graph is used. | The case cannot progress, Moretti never acts, the scene cannot end, and nothing is saved. | `src/game/Game.ts`, `src/main.ts`, `src/case/gates.ts`, `src/dialogue/graphs/*`, `src/core/scene.ts`, `src/core/save.ts`, `src/audio/*` |
| R8 | Cutaway needs a real first-floor height, does not apply storey culling at boot, and only knows the old lodge root. | First-floor geometry is not hidden from the street view. The storey never changes while Miller is stuck at `y = 0`. | `src/systems/cutaway.ts`, `src/game/Game.ts` |
| R9 | The title card and scene fade have no styles. The dialogue panel uses `display: none`. There are no reduced-motion rules, no action controls for touch, and only a bare audio mixer is created. | Motion, sound, focus, and mobile use are incomplete or broken. | `src/styles.css`, `src/ui/title-card.ts`, `src/core/scene.ts`, `src/dialogue/panel.ts`, `src/audio/audio.ts` |
| R10 | Diagnostics are hard-coded. The test hooks are missing. The first-floor cutaway test never reaches the first floor. | Tests can pass while the game is broken. The bot and visual templates cannot run. | `src/game/Game.ts`, `src/main.ts`, `tests/cutaway.spec.ts`, `tests/visual.spec.ts` |

There is also an asset mismatch. `src/npc/rosie.ts` and `src/npc/moretti.ts` load `public/models/rosie.glb` and `public/models/moretti.glb`, but neither file exists. The project already has sprite sheets for both characters. The rescue uses the sprites and does not load the missing models.

### 2.3 Current gaps in the case flow

- Eight evidence IDs exist: `needle`, `temple`, `sling`, `frame`, `sill`, `lighter`, `diary`, and `hammer`.
- Only the diary is registered as an evidence prop, and it is registered on the wrong object origin.
- Gate IDs are `entry`, `body`, `room`, `lighter`, `stairs`, `rosie`, `diary`, and `hammer`.
- The diary gate needs the diary to be tagged and bagged as `lodge.diary`.
- The hammer gate needs the hammer to be tagged and bagged as `yard.hammer`.
- The parlour gate opens when a dialogue starts on the `bang` node.
- The stairs gate opens only when the look line reaches `verandah.stairs`.
- No code calls `gateTracker.update(playerFeet)`, sends `tag:bagged`, or emits the events needed by the tracker.

---

## 3. Target Scene 1 walkthrough

This is the acceptance path. A player may do the middle steps in another order. No step may lock another step.

| Step | Player action | Expected result |
| --- | --- | --- |
| 0 | Start on the street. Walk to the steps and into the hall. | Title card fades. Tape lifts as Miller approaches. The neon flickers. Gate `entry` opens when Miller enters the hall. |
| 1 | Talk to Rosie at reception. | Reception dialogue names Room 1A and the parlour. Rosie stays at reception until Miller enters 1A. |
| 2 | Walk up the main stairs and enter Room 1A. | Storey changes to the first floor. Room 1A is visible. Rosie relocates off-screen to the parlour. |
| 3 | Look at and examine the six clues in Room 1A: needle, temple, sling, frame, sill, lighter. | Each clue files once. Gates `body`, `room`, and `lighter` open when their evidence is complete. |
| 4 | Walk through the verandah door and look at the external stairs. | Look line shows the stairs. Gate `stairs` opens from `verandah.stairs`. |
| 5 | Go down the main stairs and talk to Rosie in the parlour. | Parlour dialogue starts on `bang`. Gate `rosie` opens. |
| 6 | Examine the diary on the parlour table, then tag it. | Examine files `diary`. Tag sends Moretti to the table. He bags `lodge.diary`, plays his bag line, and gate `diary` opens. |
| 7 | Go back through 1A and the verandah, then down the external stairs to the yard. Examine the hammer by the shed, then tag it. | Examine files `hammer`. Moretti follows and bags `yard.hammer`. His bag line plays and gate `hammer` opens. |
| 8 | Talk to Moretti. | Before all gates are open, he says his standby line. After all gates are open, he starts the theory dialogue. |
| 9 | Finish the theory dialogue through the final `sir` node and close it. | The scene fades to black, saves `scene1` with all evidence, sets completion, and holds. |

The diary and hammer may be bagged in any order. Room 1A clues may be examined in any order. The world never refuses a gate.

---

## 4. Rescue phases

Phase 0 checks the baseline. Five build phases follow. Each phase has an exit condition. Do not start a later phase until the earlier exit condition is true.

### Phase 0: Baseline and guardrails

**Goal:** Know what the current build does before changing it.

Actions:

1. Install dependencies from the lockfile.
2. Run `npm run build` and `npm test`. Record the real failures. Do not treat existing tests as proof that the game works.
3. Open the game and record the current console errors, missing requests, and visual state.
4. Add `gsap` only in Phase 4, when it is first used. It is the only new runtime dependency.
5. Do not change story data, evidence IDs, gate IDs, or dialogue graphs during the rescue.

**Exit condition:** The baseline build and test output is recorded, and each failure is linked to a finding above.

---

### Phase 1: One world, real floors, real collision

**Goal:** Build the full physical world and let Miller walk it at the correct height.

#### 1.1 Build Room 1A

Create `src/world/room1a.ts`.

- Put Room 1A on the first floor on the +X side of the hall. It must connect to the hall and to the verandah threshold.
- Use the existing kit pieces, `ROOM_1A` palette, and existing textures.
- Match the sash opening to `FIRST_WINDOW` in `lodge.ts` and the verandah threshold at x = 6.3, z 0.6 to 1.5.
- Keep the sash and verandah geometry inside the existing light budget. Do not block the sun path to the bed.
- Add the bed and body area, sash, frame, lighter, furniture, and enough dressing for the room to read as a lived-in guest room.
- Add the six Room 1A clue objects and their hit volumes.
- Add floor regions and solids for the room. Ensure a continuous floor at both doorways.
- Tag walls, floors, ceilings, and props with `userData.kind` and `userData.storey` so cutaway works.

To stop layout drift, move shared first-floor numbers into one module, such as `src/world/layout.ts`, or export them from one owner file. `lodge.ts`, `room1a.ts`, and `verandah.ts` must import the same values instead of copying them.

Use these objects in Room 1A:

| Object ID | Purpose |
| --- | --- |
| `1a.needle` | Syringe. Files `needle`. |
| `1a.temple` | Left temple. Files `temple`. |
| `1a.sling` | Rubber tie. Files `sling`. |
| `1a.frame` | Photo frame. Files `frame`. |
| `1a.sill` | Windowsill. Files `sill`. |
| `1a.lighter` | Cigarette lighter. Files `lighter`. |

Look-only dressing can include `1a.sash`, `1a.wardrobe`, `1a.drawer`, `1a.magazines`, `1a.note`, and `1a.map` where the room needs them. None of these files evidence or opens a gate.

#### 1.2 Assemble the world once

In `src/game/Game.ts`:

- Build `lodge`, `room1a`, `verandah`, and `yard`.
- Add all four groups to one world group under the scene.
- Merge all `solids` and `floors` arrays for collision.
- Remove the `Stage`-created floor. Do not add floor geometry from `Stage`.
- Do not move existing prop objects into another group. Keep each prop in the world group that owns it.
- Replace the rendering role of `Stage` with a plain registry of interactables. The registry stores the object or hit proxy, description, examine text, evidence ID, tag flag, stand point, and range. It adds no geometry.
- Add the yard hammer as `yard.hammer` and the verandah stairs as `verandah.stairs`.
- Add invisible hit proxies that follow moving NPCs. Generous hit volumes keep touch and mouse selection reliable.

#### 1.3 Use the collision solver

- Create one `BoxCollisionSolver` with the merged solids and floors.
- Store Miller's real feet height in `player.position.y`.
- On each update, move toward the target in small steps and call `solver.resolve` for each step.
- Use `groundAt` to set the floor height and surface. Use the existing step limits from `PLAYER.stepUp` and `PLAYER.stepDown`.
- Remove the rectangle-only bounds and the flat `y = 0` movement.
- Keep Miller off walls and furniture. Let him slide along walls.
- Pick floor points from the real walkable surfaces, not from one infinite plane at `y = 0`. A click on the first floor must target the floor around Miller's current height, not the ground floor below.
- For object clicks, use an authored stand point on the same floor as the object. Check that the point is valid with `solver.groundAt` and `solver.isClear`. If it is blocked, try nearby points around the object.
- If a straight route is blocked, stop at the nearest reachable point. Do not teleport. Do not fire the action until Miller is in range.
- Keep the route helper small. Author doorway waypoints only where a straight route needs them. Do not build a full pathfinding system for this rescue.

#### 1.4 Anchor characters to the floor

In `src/sprites/billboard.ts`:

- Keep the billboard root at foot level.
- Raise the sprite plane by half the sprite height so the feet rest at `y = 0` on the root.
- Put the shadow just above the floor at `y = 0.02`, not at negative half-height.
- Recalculate the plane height when `setScale` runs.
- Keep the plane facing the camera and preserve the existing left/right view flip.

In `src/game/Game.ts`:

- Place Rosie at her active station, behind the reception desk at first.
- Do not import `src/npc/rosie.ts` or `src/npc/moretti.ts`. They load missing GLB files. Keep them unused for now.
- Add sprite-based NPC controllers. Use one module for Rosie and one for Moretti, or one shared module with clear sections.

#### 1.5 Run world motion and cutaway

- Call `lodge.update(elapsed, delta, playerPos)` once per frame. Change the method to use `delta` so tape lift speed does not depend on frame rate.
- Call `cutaway.update(player.position)` after all world groups are attached.
- Make the cutaway threshold follow Miller's real feet height, just below the first-floor level.
- Apply initial storey culling and wall visibility in the cutaway constructor, not only after a storey change or camera move.
- Tag every mesh that cutaway should manage. Do not hide exterior walls, the verandah roof, or yard fences by storey unless they block the view of the current room.
- Verify that Room 1A walls still read correctly at the default camera angle.

**Exit condition:** Miller can walk from the street, through the hall, up the main stairs, into Room 1A, out to the verandah, down the external stairs, and into the yard. Walls stop him. Floors, stairs, and cutaway work at both levels. No Room 1A evidence is wired yet.

---

### Phase 2: Controls, interaction, and characters

**Goal:** Make selection, movement, look, examine, tag, talk, and the notebook reliable on mouse, keyboard, and touch.

#### 2.1 Separate a click from a camera drag

Replace the current mixed pointer handling with one small input flow:

- On pointer down, record the pointer ID and start position. Do not treat it as a click yet.
- After 6 CSS pixels of movement, mark the gesture as a camera drag.
- While dragging, orbit the camera. On pointer up, clear the drag state and do not run a click action.
- If movement stays under the threshold, treat pointer up as a click or tap.
- Support one primary pointer for movement and camera. Do not let a second touch start a drag or click.
- Do not run a full-scene raycast every frame. On fine pointers, run hover picking only when the pointer moves. Touch has no hover.

#### 2.2 Select with hit proxies

- Put each interactable and each NPC on one hit proxy.
- Pick only the active hit proxies. Skip hidden objects, cutaway-hidden objects, and proxies behind closed UI.
- Translate the pointer position to normalized device coordinates from the real canvas rectangle.
- Pick the nearest proxy. Walk from the proxy to the registry entry. Do not use group origins as world positions.
- Show a pointer cursor only when the pointer is over a selectable proxy.

#### 2.3 Use one clear interaction flow

Use a small interaction state: idle, walking to target, in range, acting, or blocked by UI.

Define the verbs:

- **Look:** Show the look line when Miller is within range. Hover can show the look line for an object in range. Look never walks Miller and never files evidence.
- **Examine:** Walk to the object, then file evidence and show the examine line. This is the only verb that files evidence.
- **Tag:** Send Moretti to bag a taggable object. It is available only after the object has been examined and Moretti has joined Miller.
- **Talk:** Start the NPC's current dialogue.
- **Notebook:** Open or close the case file.

Rules:

- Clicking or tapping an object selects it and walks Miller to its stand point.
- Hovering never walks Miller, changes the selected target, or files evidence.
- When Miller arrives and is in range, the object stays selected, the look line shows, and `look:enter` fires once if the look line has not already shown for this object.
- Leaving the object or selecting another one fires `look:exit` for the old object.
- Do not fire `look:enter` every frame or again on every hover for the same object. The stairs gate depends on a clean entry event.
- Clicking the floor cancels any pending object action and walks to the new point.
- A new object click cancels the old walk and target.
- Actions do nothing while Miller is out of range.
- Do not file evidence on the click that starts the walk.
- Stop Miller before an examine, tag, or talk beat begins.
- Selecting a look-only object shows the look line and offers no examine or tag action.

Examine:

1. Emit `examine:start`.
2. Hold the examine beat briefly so the foley can start and a fast double click cannot file twice.
3. Call `caseFile.file(evidenceId, objectId)` once.
4. Show the examine text.
5. Emit `examine:complete`.

Tag:

1. Emit `tag:requested`.
2. Send Moretti to the object using Miller's current feet as the approach point.
3. Disable all new tag actions until Moretti has finished.
4. When Moretti finishes, emit `tag:bagged` once.
5. Hide the bagged object and its hit proxy.
6. Open the matching bag dialogue when no other dialogue or notebook is open. If one is open, queue the bag line until it closes.

#### 2.4 Add action controls and keyboard use

- Show a small context action button when Miller is in range of a selected object. Its label matches the action: `Look`, `Examine`, `Tag`, or `Talk`.
- Show a notebook button at all times outside dialogue and the ending fade.
- On desktop, `E` runs the current action. On touch, tap the action button. Keep buttons at least 44 by 44 CSS pixels on coarse pointers.
- `N` toggles the notebook. Do not open it during dialogue or after the ending fade.
- `Esc` closes dialogue first, then the notebook.
- In dialogue, keep `Space` or `F` to continue, `1` to `9` to choose, and `Esc` to leave.
- In the notebook, keep arrow selection, `Enter` to pick an item, and `Esc` to close.
- Use responsive hint text. Do not show mouse and keyboard hints on touch screens.
- Add visible focus styles. Do not leave focus inside a closed dialogue panel or notebook.
- Hide action and notebook buttons during dialogue or move focus out of the world.

#### 2.5 Rosie moves between two stations

Use the positions and dialogue IDs in `STATIONS` from `src/npc/rosie.ts` as the source, but drive a sprite:

- At reception: position (3.5, 0, 3.15) behind the desk. Face toward the entrance. Her talk action starts `rosie.reception`.
- At the parlour: position (-3.05, 0, 0.75) near the street window. Face into the room. Her talk action starts `rosie.parlour`.
- Move her hit proxy and any solid box when she moves station.
- Keep her at reception until Miller first enters Room 1A. Then move her off-screen to the parlour before Miller comes back down. This makes the reception line true when she says it.
- Set her facing so she reads correctly from the default camera. Test it in the running game, not only in code.
- Her sprite always faces the camera. Select the front, three-quarter, or profile view from camera angle and facing as the billboard already does.

#### 2.6 Add Moretti as a sprite

Use `src/npc/moretti.ts` as a reference for follow and bag logic. Replace its GLB model and limb animation with a `Billboard`.

- Spawn Moretti near the tape at about (2.2, footpath height, -1.9).
- He joins Miller when Miller comes within 4.5 metres, which happens on the only route to the steps.
- Follow Miller with a breadcrumb trail of recent feet positions. Keep about 2 metres back. Drop old crumbs and rejoin at the nearest point on the trail.
- Move Moretti with the same collision solver as Miller. Use a dynamic collision box only while he is stopped so he cannot trap Miller.
- On a tag request, freeze the current trail plus Miller's approach point. Walk that route to the object.
- If Moretti stalls near the object, let him reach and bag from a forgiving position. Never leave a tag pending forever.
- Show a small walk bob and a short dip-and-hold bagging motion through the Three.js loop. Do not use GSAP for this motion. The bag hold is about 1.1 seconds.
- After bagging, face Miller again and emit `tag:bagged`.
- Hide his talk action while he is walking to or bagging an object.

Moretti's talk action depends on progress:

- If not all eight gates are open, start `MORETTI_STANDBY`.
- If all eight gates are open, start `MORETTI_THEORISE`.
- Do not show a checklist. He is the only progress signal.

#### 2.7 Connect the game state

`Game` remains the single orchestrator:

- Own `CaseFile`, `GateTracker`, `SceneManager`, `Audio`, `Hud`, `DialogueRunner`, `DialoguePanel`, `Notebook`, the collision solver, and the input flow.
- Use one look-line element and one HUD host. Remove the duplicate HUD elements currently built inside `Game.buildUI`.
- Call `gateTracker.update(player.position)` once per frame.
- Stop Miller and cancel pending actions when a dialogue or the notebook opens.
- Keep the render loop running while the notebook is open. Keep the notebook opening instant. Do not add a keyboard-open animation.
- Keep the code able to dispose or tear down UI and audio on reload in tests.
- Do not use `Stage` to build any new scene objects.

**Exit condition:** On desktop and touch, a player can select any object, walk to it, see its look line, run its action, talk to Rosie at both stations, and watch Moretti follow and bag a test object. No scene completion yet.

---

### Phase 3: Complete the case flow

**Goal:** Make all eight clues, all eight gates, both bags, the theory dialogue, the ending fade, and the save work together.

#### 3.1 Wire every evidence and interaction object

Use `SCENE1_EVIDENCE` as the only source for evidence look and examine text. Read it through `getEvidence(id)`. Do not copy the lines into `Game`.

| Object ID | Place | Look / examine evidence | Tag result |
| --- | --- | --- | --- |
| `1a.needle` | Room 1A, body | `needle` | Not taggable |
| `1a.temple` | Room 1A, body | `temple` | Not taggable |
| `1a.sling` | Room 1A, body | `sling` | Not taggable |
| `1a.frame` | Room 1A, bed area | `frame` | Not taggable |
| `1a.sill` | Room 1A, sash | `sill` | Not taggable |
| `1a.lighter` | Room 1A | `lighter` | Not taggable |
| `verandah.stairs` | Verandah | Look only: external stairs | Not taggable |
| `lodge.diary` | Parlour table | `diary` | `lodge.diary` |
| `yard.hammer` | Yard, by the shed | `hammer` | `yard.hammer` |

Keep the existing look-only descriptions for scenery such as the desk, phone, television, lamp, parlour table, and Commodore. Add a short, plain look line only where an object has none. None of them file evidence or open a gate.

Keep the foley object names in `src/audio/foley.ts` in mind when naming parts: `1a.sash`, `1a.sill`, `1a.wardrobe`, `1a.drawer`, `1a.magazines`, `1a.note`, `1a.map`, `1a.frame`, `1a.lighter`, `lodge.diary`, and `lodge.ashtray`.

#### 3.2 Connect the gate tracker

Create one `GateTracker(caseFile)` and keep it for the whole scene. It must receive these real events:

| Gate | ID | Opens when |
| --- | --- | --- |
| 0 | `entry` | Miller stands inside the hall box (`x -1.75..1.75`, `z 0..5.2`, ground level). |
| 1 | `body` | `needle` and `temple` are filed. |
| 2 | `room` | `sling`, `frame`, and `sill` are filed. |
| 3 | `lighter` | `lighter` is filed. |
| 4 | `stairs` | Look line enters `verandah.stairs` (`seen`). |
| 5 | `rosie` | Parlour dialogue starts on node `bang` (`heard`). |
| 6 | `diary` | `lodge.diary` is bagged. |
| 7 | `hammer` | `yard.hammer` is bagged. |

Required event wiring:

- `look:enter` from the interaction flow, once per object entry.
- `dialogue:start` from `DialogueRunner`. Start `ROSIE_PARLOUR` at its default start node `bang`.
- `tag:bagged` from Moretti after the bag motion finishes.
- `evidence:filed` from `CaseFile.file`.
- `gate:unlocked` from the tracker. Do not show a checklist. Use it only for test diagnostics and the Moretti exit check.

No gate blocks the world. Every gate must be reachable in any order the player can walk.

#### 3.3 Add taggable evidence objects

- The diary object is `lodge.diary` in the parlour. The evidence ID is `diary`, and the bag ID is also `lodge.diary`.
- The hammer object is `yard.hammer` by the shed. The evidence ID is `hammer`, and the bag ID is `yard.hammer`.
- `Tag` appears only after the object has been examined. This keeps every bagged clue in the case file.
- On tag completion, use `MORETTI_BAG[objectId]` for the bag dialogue.
- Hide the diary or hammer after the bag animation finishes so the world matches the story.
- If a bag is retried after an interrupted state, keep it idempotent: one evidence entry, one bag event, one gate.

#### 3.4 Connect the parlour and reception dialogue

- Rosie at reception starts `ROSIE_RECEPTION`.
- Rosie in the parlour starts `ROSIE_PARLOUR`.
- The look line and talk hint come from her current station.
- Switch the station once, when Miller first enters Room 1A.
- Both graphs must close cleanly with `Space`, `F`, or `Esc`. Cancelling the parlour dialogue after its first node still counts as heard, because `dialogue:start` already fired on `bang`.

#### 3.5 Finish Scene 1

- Moretti talk checks `gateTracker.allUnlocked` at the moment the talk action starts.
- `MORETTI_THEORISE` choice `wait` ends at `hold` and returns to play. It does not complete the scene.
- `MORETTI_THEORISE` choice `run` plays through to the final node `sir`.
- The last line must remain readable. Trigger the ending after the player advances past `sir`, not before the line shows.
- On ending:
  1. Lock movement, actions, and notebook input.
  2. Emit `scene:complete` for `scene1`.
  3. `SceneManager` saves `version: 1`, `current: 'scene1'`, `completed: ['scene1']`, and the filed evidence IDs in catalogue order.
  4. `SceneManager` fades the screen to black over the ending fade.
  5. Hold the black screen. Do not add a title card or start Scene 2.
- If storage fails, the game still finishes. `Save` already handles blocked storage.
- A reload still boots Scene 1. Do not block replay based on the save. Scene 2 does not exist yet.
- Set completion only once, even if the last key is pressed twice.

**Exit condition:** A real input run can file all eight evidence items, open all eight gates, bag the diary and hammer, finish the theory dialogue, see the ending fade, and read a valid save from local storage.

---

### Phase 4: Audio, interface, and motion polish

**Goal:** Make the complete scene feel finished without adding noise or delay.

#### 4.1 Connect the audio system

- Replace the bare `Mixer` in `Game` with the `Audio` facade.
- Call `audio.unlock()` on the first real pointer or keyboard gesture. Browsers block audio until a gesture occurs.
- Call `audio.update(player.position)` once per frame so the ambience zone follows Miller through the street, lodge, Room 1A, verandah, and yard.
- Emit `player:footstep` from Miller's movement based on distance walked, ground surface from the collision solver, and current speed. The footsteps class already listens to this event.
- Let the existing foley listeners play on `examine:start`, `tag:bagged`, `casefile:open`, and `casefile:close`.
- Do not add a sound or sting when evidence is filed or a gate opens. The existing foley notes forbid discovery stings.
- Do not create a second audio context.

#### 4.2 Motion tokens and interface motion

Add motion tokens to `src/styles.css`:

```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --motion-fast: 160ms;
  --motion-base: 200ms;
}
```

Use these motion values:

| Element | Tool | Motion | Reduced motion |
| --- | --- | --- | --- |
| Dialogue panel | CSS | Opacity 0 to 1 and `translateY(8px)` to 0. Enter and leave take 200ms with `--ease-out`. Keep the panel mounted while closed. Use `inert`, `aria-hidden`, `pointer-events: none`, and visibility instead of `display: none`. | Remove the translation. Keep a short 120ms opacity change. |
| Dialogue and action buttons | CSS | On press, scale to 0.97 over 160ms with `--ease-out`. Hover tint only on fine pointers with hover support. | Remove the scale. Keep the color change. |
| Look line | CSS | Opacity only over 150ms with `--ease-out`. | Keep a short opacity change. |
| Notebook | None | Open and close instantly. Do not animate the keyboard-opened notebook. | Same. |
| Title card | GSAP | Fade in over 0.4s with `power2.out`, hold 2.2s, fade out over 0.6s with `power2.out`. Use `autoAlpha`. | Short opacity-only timeline: 0.2s in, 1.2s hold, 0.2s out. |
| Ending fade | GSAP | Fade to black over 0.6s with `power2.out`. Use `autoAlpha`. Block input once the fade starts. | Fade over 0.15s. |
| Camera, walking, sprites, neon, tape, Moretti bagging | Three.js loop | Keep these in the per-frame update. Do not move them to CSS or GSAP. | Keep core game timing. Do not add extra decorative motion. |

Other motion rules:

- Do not animate layout properties such as width, height, top, or left. Use opacity and transform.
- Do not bounce, slide large panels across the screen, or delay the next dialogue line for decoration.
- Use `gsap.matchMedia()` for both GSAP timelines. Clean up each timeline when the media query stops matching or the component is removed.
- Use `autoAlpha` so hidden overlays leave the accessibility tree and do not catch clicks.
- The title card must not block input. It sits over the live world and ignores pointer events.
- The ending fade must block input once visible.
- The title card must finish and be removed before any screenshot baseline is taken. Test hooks must be able to skip or settle it.

#### 4.3 Add the missing overlay styles

- Add `.title-card` styles: fixed full-screen black overlay, centered white text, two lines, no pointer events, high but non-interactive z-index.
- Add `.scene-fade` styles: fixed full-screen black overlay, hidden at start, no pointer events while hidden.
- Keep dialogue, notebook, look line, and action bar in consistent panel styles.
- Make sure the hint, action bar, and dialogue panel do not overlap at desktop or mobile sizes.
- Respect safe-area insets on phones.
- Ensure the closed dialogue panel cannot receive keyboard focus.
- Move focus to the dialogue panel's first choice when choices appear. Return focus to the game or action button when it closes.

#### 4.4 Camera and feel

- Keep orbit and zoom constrained as they are today.
- Stop orbit changes when the drag ends.
- Do not let a drag select an object or walk Miller.
- Do not move the camera on every dialogue line.
- Keep `look-line` text changes calm. The line fades in and out; it does not jump around the screen.

**Exit condition:** Sound starts after the first gesture, ambience changes by zone, footsteps match the surface, foley plays on actions, the title and ending use GSAP, UI motion follows the table, and reduced-motion mode removes translation and scaling.

---

### Phase 5: Diagnostics, test hooks, and verification

**Goal:** Make failures visible and prove the complete scene works.

#### 5.1 Replace hard-coded diagnostics

Publish live values to `window.__THREE_GAME_DIAGNOSTICS__` every frame or when state changes:

- `frame` and `elapsed`.
- `complete` and `completedSceneId`.
- `player.position` with real x, y, and z, plus real speed and current surface.
- `storey` (0 or 1).
- `focusedId`, `inRange`, and current action state.
- `evidence` and `filedCount`.
- `gates`, `gateCount`, and `targetGateCount` (8).
- `bagged` IDs.
- `rosieStation` and `morettiState`.
- `dialogue.active`, `dialogue.graphId`, and `dialogue.nodeId`.
- `notebookOpen`.
- `audioUnlocked`.
- Renderer and canvas data that already exist.

Keep the template-compatible `score` and `targetScore` fields as aliases for unlocked gate count and total gates (8). Do not hard-code any of these values.

#### 5.2 Add real test hooks

Implement `window.__THREE_GAME_TEST_HOOKS__` with the names used by the existing templates:

- `seed(value)`: reset any seeded visual randomness.
- `setState('active-play' | 'complete')`: put the game in a deterministic state for a baseline.
- `setPausedForScreenshot(paused)`: freeze simulation updates while rendering the current frame.
- `setReducedMotion(enabled)`: freeze idle and ambient motion for a stable frame.
- `hideDebugUi(hidden)`: hide any debug UI before capture.

Test hooks may set up a state for visual baselines. The full playthrough test must use real pointer, touch, and keyboard input instead of jumping through state.

#### 5.3 Update and add tests

Update `tests/cutaway.spec.ts`:

- Replace fixed sleeps with polling on diagnostics where possible.
- Check that ceilings are hidden at boot.
- Check that first-floor floors and props are culled at boot from the street view.
- Walk the real route up the stairs. Assert `storey === 1` and Miller's real height.
- Assert first-floor visibility after arrival.
- Check that dragging the camera changes which walls are hidden, and does not move Miller.
- Assert that wall visibility changes at different camera angles.

Update `tests/visual.spec.ts`:

- Keep the nonblank canvas, no-error, and click-to-move checks.
- Let the title card settle or hide it for a stable screenshot.
- Use real projected click coordinates and poll for movement.

Add `tests/interaction.spec.ts`:

- A drag does not walk Miller, select an object, or fire an action.
- A click on a nested visual object resolves through its hit proxy.
- An object click walks to a valid stand point before showing the action.
- Examine is unavailable out of range and files evidence only once.
- Look does not file evidence.
- Tag is unavailable before examine and before Moretti has joined.
- `E`, `N`, `Esc`, dialogue keys, and notebook arrow keys work.
- Touch/tap shows and uses the action button.

Add `tests/scene1.spec.ts`:

- Start from the street with a clean save.
- Use real input to complete the full walkthrough in Section 3.
- Assert all eight evidence IDs, all eight gates, both bagged IDs, Rosie's station change, and the final dialogue graph and node.
- Assert the ending fade, completion diagnostics, and `localStorage` save contents.
- Assert zero console errors and zero page errors.
- Give the test enough time for the full route. Do not skip steps with test hooks.

Add one reduced-motion check:

- Emulate `prefers-reduced-motion: reduce`.
- Assert dialogue motion has no vertical translation, buttons do not scale, and the title/ending fades are short opacity changes.
- Check that the title and ending still show and hide cleanly.

Keep `tests/visual-regression.template.ts` and `tests/bot-playtest.template.ts` as templates unless visual baselines are needed. With real hooks and diagnostics, they can be enabled later.

#### 5.4 Run the checks

1. Run `npm run build` (TypeScript check and Vite build).
2. Run the focused tests for cutaway, interaction, visual, and Scene 1.
3. Run the full Playwright suite on desktop. Run the touch path on the mobile project.
4. Check the console and network log for missing models, textures, and audio errors.
5. Do a short manual play session in the browser:
   - Watch the title card.
   - Walk the full route.
   - Read dialogue and test every choice.
   - Examine and tag both baggable clues.
   - Finish the theory and check the save.
   - Repeat with reduced motion enabled.
   - Check the mobile layout at a narrow width.

**Exit condition:** Build passes, all focused tests pass, the full Scene 1 playthrough passes from real input, reduced motion passes, and the manual check finds no blocking defect.

---

## 5. Likely file map

**Create**

- `src/world/room1a.ts`
- `src/world/layout.ts` (if shared first-floor numbers need one owner)
- `src/npc/rosie-sprite.ts`
- `src/npc/moretti-sprite.ts`
- `tests/interaction.spec.ts`
- `tests/scene1.spec.ts`

**Update**

- `src/game/Game.ts`
- `src/main.ts`
- `src/player/player.ts`
- `src/sprites/billboard.ts`
- `src/systems/cutaway.ts`
- `src/systems/iso-camera.ts`
- `src/dialogue/panel.ts`
- `src/ui/hud.ts`
- `src/ui/title-card.ts`
- `src/core/scene.ts`
- `src/styles.css`
- `src/vite-env.d.ts`
- `src/world/stage.ts` (or remove it from the active path)
- `tests/cutaway.spec.ts`
- `tests/visual.spec.ts`
- `package.json` and `package-lock.json` (add `gsap` only)

**Leave alone**

- Evidence IDs and copy in `src/case/evidence.ts`
- Gate order, IDs, and conditions in `src/case/gates.ts`
- Dialogue copy and graph structure in `src/dialogue/graphs/*`
- Missing GLB modules `src/npc/rosie.ts` and `src/npc/moretti.ts` (do not import until real models exist)

---

## 6. Main risks and responses

| Risk | Response |
| --- | --- |
| Click-to-move gets stuck on doorways, stairs, or furniture corners. | Use collision sliding, valid stand points, and a few authored doorway waypoints. Test the full route with real clicks. |
| Room 1A walls vanish or stay solid at the wrong camera angles. | Tag every mesh with kind and storey. Test both storeys at several camera angles. |
| Cutaway hides a wall that should show the verandah or yard. | Keep exterior and outdoor geometry outside storey hiding unless it blocks the current room. Check it in the running game. |
| Moretti gets stuck or blocks Miller. | Follow Miller's trail, resolve his moves with the same solver, collapse his solid while moving, and let him bag from a reachable spot after a stall. |
| Bag dialogue interrupts another action. | Queue the bag dialogue until any open dialogue or notebook closes. |
| Audio does not start on some browsers. | Unlock only on a real gesture and keep `audio.unlocked` visible in diagnostics. |
| Title card makes screenshot tests flaky. | Use GSAP `matchMedia`, let test hooks settle or hide overlays, and take baselines only after the timeline finishes. |
| More than one system owns the look line or UI root. | Use one HUD host and one look-line element. Remove duplicate DOM creation. |
| Scope grows back toward Scene 2 or a full navigation rewrite. | Stop at one complete Scene 1. Use kit geometry and sprites only. |

---

## 7. Done when

- [ ] The game boots with no console or page errors and no missing-asset requests.
- [ ] The title card fades in, holds, and fades out over the live scene without blocking input.
- [ ] `lodge`, Room 1A, verandah, and yard render as one world with no duplicate floor.
- [ ] Miller walks with real collision on every floor and both stair flights.
- [ ] Cutaway handles the street, ground floor, Room 1A, verandah, and yard.
- [ ] Drag orbits the camera and never selects or walks.
- [ ] Mouse, touch, and keyboard users can select, look, examine, tag, talk, and open the notebook.
- [ ] Rosie is at reception first and in the parlour after Room 1A.
- [ ] Moretti joins, follows, bags the diary and hammer, and gives the correct standby or theory dialogue.
- [ ] All eight evidence items can be filed, and each files once.
- [ ] All eight gates open from real events.
- [ ] The title and ending use GSAP. Dialogue and button motion use CSS. World motion stays in the loop.
- [ ] Reduced motion removes translation and scaling without hiding feedback.
- [ ] The notebook opens instantly and works with `N`, `Esc`, arrows, and `Enter`.
- [ ] Audio unlocks on the first gesture, changes ambience by zone, and plays footsteps and foley.
- [ ] Finishing the theory fades to black, writes a valid save, and holds.
- [ ] `npm run build` passes.
- [ ] Cutaway, interaction, visual, reduced-motion, touch, and full Scene 1 playthrough tests pass.
- [ ] No Scene 2, new 3D models, or new story content were added.
