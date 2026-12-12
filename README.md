# Cask & Catacomb — Descent to -10

A dark fantasy pixel-art roguelike that starts in a tavern with two cats. Fight through nine procedurally generated floors, steal the Clockwork Astral Reliquary from the vault on Floor -10, and climb back to the Tavern. The return trip brings faster shadow respawns and a 5,000-coin bounty if you make it home.

## Tower duels

The tower is optional. Duelists deflect projectiles. When a duel starts, the house lends you an iron sword in each ranged slot and returns your gear when the duel ends. The melee part of a Godforsaken katana still works. Long melee attacks must land within 64 pixels.

Walk onto a glowing relic after a duel to equip it for the rest of the run. Either partner can collect it for both. The symbols beside the floor number show which relics you have. If you leave one behind, it stays on that floor until the run ends.

## +1 · The Last Belfry

Look for wooden steps along the east wall of the Tavern. You can turn back until you ring the bell in the centre. In co-op, both standing players must gather at the bell. Once you ring, the stairs lock until Dame Vesper yields. Defeat ends the run.

Vesper sidesteps incoming shots and circles between attacks. Step across the marked lane before she lunges. Leave the red disc before she sweeps. Every third attack rings the bell. Stand in the quiet centre or outside the ring. Gold marks her recovery, when direct hits deal 150% damage. She speeds up below half health.

Vesper’s Spur gives the whole party 8% faster movement and 15% shorter dash cooldowns for the rest of the run. The gold star beside the floor number marks the reward. It stacks with equipment and other relics. Victory unlocks **For Whom the Bell Tolls** (400 points), drops one 500-gold diamond and opens the north stairs. Tower visits leave dungeon time, depth and floor progress alone.

## +2 · The Red Gallery

Challenge Ash the Unbound at the red sash. Ash closes the gap, circles, backs off and sometimes dashes out of a swing. Watch the red sector for a cut or the long lane for a dash. Step aside and counter when the gold circle appears.

Victory unlocks **A Step Ahead** (550 points), drops two 500-gold diamonds and opens the north stairs. Ash’s Sash increases dash speed by 12% while keeping the same duration.

## +3 · The Starless Orrery

Turn the dial to challenge Sister Meridian. In co-op both players must be nearby. Watch for the travelling star that reveals her next position. Starfall locks onto each player’s position. Move off the marks. During the cross, stand between the rays. During the eclipse, stay in the blue ring. Strike when the gold circle appears.

Winning unlocks **Written in the Stars** (700 points) and drops three 500-gold diamonds. Meridian’s Lens reduces attack cooldown by 12% and increases movement speed by 4%. With the Spur, the party moves 12.32% faster. Relics last for the run and stack with gear. You can return for uncollected diamonds, but each duel pays once.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Joystick |
| Attack | Space or J | Tap Attack, or hold at maximum weapon level |
| Dash | Shift or K | Dash |
| Interact | E or Enter | Tap Use, or slide from Attack and lift on Use |
| Swap weapons | Q | Swap |

Each floor unlocks after its original wardens die. Shadow respawns and summoned minions do not relock the stairs. Bats follow the open corridors, and embedded enemies recover to a valid floor position.

The barkeep heals you, and cats offer health or coins. Compass arrows are on by default and can be toggled in **Settings → Main**. Red arrows point toward a defender needed to open the stairs. The gold arrow leads down or to the Reliquary, and the cyan arrow leads up during the escape. The scoreboard stores completed runs locally and submits them to LootLocker.

## High scores

Trophies on the title and pause screens show achievements earned on this browser. The personal points record adds achievement points to the gold earned in a run. The Classic and Ultra-nightmare leaderboards use the ranking rules below.

Choose a name on the title screen or keep the suggested one. Open **Settings** from the pause or results screen. **Main** lets you change your name, toggle compass arrows, and start every new run in Ultra-nightmare. **Graphics** adjusts brightness, contrast, and field of view (1.00–4.00). **Audio** toggles sound effects, and **Controls** rebinds gameplay keys or restores their defaults. **Save** keeps your changes in this browser. **Back** discards them. On death or return with the Reliquary, the scoreboard records the name used on that run. Choose **High scores** from the pause menu, or press E or tap **Use** at the whiteboard on the Tavern’s north wall. Closing the scoreboard returns you to where you opened it. **Personal** shows runs saved in this browser, including runs played under earlier names. It sorts each run by its place on the corresponding Classic or Ultra-nightmare board. Equal places share a number, with Classic first. When connected, Personal includes ranked runs and uploads awaiting sync. If a board is unavailable, its locally saved runs appear with a dash until their places can be checked. In local-only games, places come from each mode’s local board. In Loadout, the Reliquary marks a successful return and a grey heart marks Ultra-nightmare. They appear in that order before the weapon, hat, and shoes. Use the left and right arrows to switch boards, up and down to page through runs, and E again to close.

Successful returns rank ahead of every loss. Within each group, the deepest floor reached comes first. At equal depth, wins rank by fastest dungeon time to the millisecond, then by most gold. Losses at equal depth rank by most gold alone. Tied runs share a place. A return from −15 through the Royal Portal counts at depth −15, just like a return on foot. The display caps gold at 999M and time at 99:59:59. Hover over either value to see the full amount. Pauses and tavern visits stop the clock.

For unfinished runs, the game internally tracks progress by combining the deepest floor reached with the number of different floors entered from below while carrying the Reliquary. Returning from −13 to −11 earns two. Repeating those stairs earns zero. The scoreboard and results screen show **Depth**, the deepest floor visited. The equipment icons show the most-used weapon by attacks and the longest-worn hat and shoes. Each cat can award coins once per run.

Speak with Shady Fella in a Trench Coat between the whiteboard and the brass lamp before your first descent. Use the arrows and Enter, or tap Yes or No. Accepting caps health at one and stops heart drops for that run.

### LootLocker on GitHub Pages

The static site ships with the public Game API key for the game’s LootLocker development environment. Classic uses `normies` and Ultra-nightmare uses `ultra_nightmare`. Local games using the same configuration share those boards with the published game.

To point a deployment at a different LootLocker environment, follow these steps.

1. Select the game and environment in the [LootLocker console](https://console.lootlocker.com/). Under **Settings → Platforms**, enable Guest Login.
2. In **Leaderboards**, create two **Generic** boards with keys `normies` and `ultra_nightmare`. Choose descending order and enable **Game API Writes** and **Metadata** on both. [Leaderboard settings](https://docs.lootlocker.com/game-systems/leaderboards/how-to/configure-leaderboard-in-web-console/)
3. In **Settings → API Keys → Game API**, copy the environment’s Game API key into `gameKey` in `src/lootlocker-config.js`. This is a browser game credential. Keep server and admin keys private. If the game has a CORS allowlist, allow the origin you serve it from, including the port for local testing. [API keys](https://docs.lootlocker.com/admin/settings/api-keys/) · [CORS settings](https://docs.lootlocker.com/admin/settings/cors-allowlist/)

With a key configured, each run submits its own ID, numeric score and run metadata to its mode’s board. The scoreboard fits up to eight runs per page according to the space available. LootLocker orders records by a numeric score. The game reads through any tied group at the page boundary and uses the exact values in the run metadata to finish ranking it. Switching tabs restores each board’s scores and page. Reopening the scoreboard or reconnecting refreshes the cache. Failed submissions stay queued in the browser and retry independently of leaderboard reads.

## Arms and encounters

Eleven weapons include the Ice Hammer, which freezes enemies and creates slippery ground, Mud Mud Sahur, which applies a non-stacking slow, and the healing Vampire Blade. Mud Mud Sahur is introduced on Floor -1, the Ice Hammer on -2, and the Vampire Blade on -4. The Katana attacks faster, and the Flame Sword burns for 60 seconds and illuminates the area during darkness effects.

Eighteen enemy types include Grave Arbalists with telegraphed bolts, Plague Crawlers with slowing venom, Ash Wraiths that blink and then materialize, and Cinder Acolytes that mark the ground before a curse strikes.

## Run locally

Serve this folder over HTTP and open [localhost:8000](http://localhost:8000).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

The game uses native JavaScript modules, Canvas and Web Audio. No build or package installation is required. For GitHub Pages, publish the root of `main`. All runtime file links are relative to the project root.

Run the progression regression checks with `node --test tests/*.test.mjs`. They cover seeded floor reachability, bat navigation through corridors, recovery from solid tiles, and clearing the last warden while shadow enemies remain.

## Add content

| File | Where to work |
| --- | --- |
| `src/content.js` | Weapon and gear stats, magic bonuses, enemy types and starting depths |
| `src/world.js` | Tavern layout, floor generation, encounter and loot placement |
| `src/sprites.js` | Pixel art and palettes. Use the named sprite in the corresponding content definition. |
| `src/audio.js` | Synthesized combat, loot and ambience cues |
| `src/combat.js` | Weapon effects and enemy behaviors. Reuse an existing AI or add a behavior for a new archetype. |
| `src/render.js` | Tile art, effects, lighting and direction indicators |
| `src/game.js` | Run state, floor transitions and interactions |
| `src/hud.js` | Live stats, equipment slots and combat meters |
| `src/item-icons.js` | Item icons shared by the HUD, high scores and run results |
