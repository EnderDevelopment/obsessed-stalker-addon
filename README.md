# Stalker NPC (Behavior Pack)

A Minecraft Bedrock Edition behavior pack that adds a stalker NPC with an affinity system, controlled only through the Stalker Wand. You can make the stalker follow you, protect you by damaging nearby monsters, steal loot from enemies, give you gifts as its trust grows, and hug you (or attack you if affinity is too low). Hitting the stalker builds an anger counter, and after three attacks it becomes a hostile stalker that hunts you down.

## Install

1. Open the packed `.mcaddon` file on a device with Minecraft Bedrock Edition.
2. Activate the behavior pack on a world.
3. Enable the Beta APIs experiment if your game version requires it (the pack uses the `@minecraft/server` script API).

## Use

1. Craft the Stalker Wand in a crafting table: one Stick and one Emerald placed diagonally (`stalker:wand`).
2. Spawn the Stalker (creative inventory or `/summon stalker:stalker`).
3. Touch the Stalker with the wand to cycle through its five requests:
   - **Follow me** – the stalker follows you.
   - **Protect me** – it damages monsters that come near you.
   - **Give me an item** – it gives a gift once affinity reaches 15; each request also raises affinity.
   - **Steal from my enemies** – it attacks up to 2 nearby monsters so their loot drops.
   - **Hug me / kill me** – it hugs you if affinity is at least 25, otherwise it hurts you.
4. Attacking the Stalker 3 times turns it hostile: your affinity resets, it stops listening to the wand, and it transforms into a hostile stalker that hunts and attacks you.

## Notes

- Model, texture and sounds use vanilla-style placeholders; a resource pack with custom textures would need to be added separately.
- Damage values, ranges and thresholds can be tuned in `entities/*.json` and `scripts/main.js`.
- Behaviors were not verified in game; test them and adjust values as needed.

---

More Minecraft Bedrock add-on projects by EnderDevelopment: https://github.com/EnderDevelopment

Project page: https://dash.enderdevelopment.com/community/32c8f97c-c84d-4311-aad8-d7790cd01a08?utm_source=github&utm_medium=readme&utm_campaign=auto_publish&utm_content=32c8f97c-c84d-4311-aad8-d7790cd01a08
