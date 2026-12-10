import { world, system, EquipmentSlot, ItemStack } from "@minecraft/server";

// ---------------- Tuning ----------------
const WAND_ID = "stalker:wand";
const STALKER_ID = "stalker:stalker";
const ATTACK_LIMIT = 3;          // attacks needed to flip to hostile
const AFFINITY_PER_GIFT = 5;
const GIFT_LUCK_THRESHOLD = 15;  // affinity needed to receive gifts
const HUG_THRESHOLD = 25;        // affinity needed for hug instead of kill on request 5
const GIFT_ITEMS = [
  "minecraft:emerald", "minecraft:iron_ingot", "minecraft:gold_ingot",
  "minecraft:bread", "minecraft:cooked_beef", "minecraft:diamond"
];
const STEAL_CANDIDATES = [
  "minecraft:iron_ingot", "minecraft:gold_ingot", "minecraft:diamond",
  "minecraft:emerald", "minecraft:bread"
];
const MODE_LABELS = [
  "Follow me",
  "Protect me",
  "Give me an item",
  "Steal from my enemies",
  "Hug me (or kill me if affinity is low)"
];

// ---------------- State ----------------
// players: map playerId -> { mode: number, affinity: number, attacks: number }
const players = new Map();
// stalkers: map entity.id -> { ownerId: string }
const stalkers = new Map();

function stateFor(player) {
  let s = players.get(player.id);
  if (!s) {
    s = { mode: 0, affinity: 0, attacks: 0 };
    players.set(player.id, s);
  }
  return s;
}

function say(player, msg) {
  player.onScreenDisplay.setActionBar("§d[Stalker]§r " + msg);
}

// ---------------- Wand interaction ----------------
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const player = ev.player;
  const target = ev.target;
  if (!target || target.typeId !== STALKER_ID) return;

  const equippable = player.getComponent("minecraft:equippable");
  const held = equippable?.getEquipment(EquipmentSlot.Mainhand);
  if (!held || held.typeId !== WAND_ID) return;

  ev.cancel = true;

  system.run(() => handleWandUse(player, target));
});

function handleWandUse(player, stalker) {
  const s = stateFor(player);

  if (s.attacks >= ATTACK_LIMIT) {
    say(player, "The stalker hates you. It will not listen anymore.");
    return;
  }

  // Bind the stalker to this player
  stalkers.set(stalker.id, { ownerId: player.id });

  // Cycle through requests
  s.mode = (s.mode + 1) % MODE_LABELS.length;
  say(player, "Request: " + MODE_LABELS[s.mode] + " (affinity " + s.affinity + ")");

  switch (s.mode) {
    case 0: return requestFollow(player, stalker, s);
    case 1: return requestProtect(player, stalker, s);
    case 2: return requestGift(player, stalker, s);
    case 3: return requestSteal(player, stalker, s);
    case 4: return requestHugOrKill(player, stalker, s);
  }
}

// ---------------- Requests ----------------
function requestFollow(player, stalker, s) {
  const look = stalker.getComponent("minecraft:look_at_player");
  if (look) look.lookAt(player.location); // face the player first
  say(player, "The stalker will follow you now.");
  s.followTarget = player.id;
}

function requestProtect(player, stalker, s) {
  say(player, "The stalker will defend you from nearby monsters.");
  s.protectTarget = player.id;
}

function requestGift(player, stalker, s) {
  s.affinity += AFFINITY_PER_GIFT;
  if (s.affinity >= GIFT_LUCK_THRESHOLD) {
    const id = GIFT_ITEMS[Math.floor(Math.random() * GIFT_ITEMS.length)];
    const item = new ItemStack(id, 1);
    const inv = player.getComponent("minecraft:inventory");
    inv.container.addItem(item);
    say(player, "The stalker gives you: " + item.name);
  } else {
    say(player, "The stalker only wants to give gifts when it trusts you more (affinity " + GIFT_LUCK_THRESHOLD + "+).");
  }
}

function requestSteal(player, stalker, s) {
  // Steal from nearby hostile mobs' loot by damaging them (their drops fall)
  const dim = stalker.dimension;
  const mobs = dim.getEntities({ location: stalker.location, maxDistance: 12 });
  let stolen = 0;
  for (const m of mobs) {
    const families = m.getComponent("minecraft:type_family");
    if (!families?.hasType("monster")) continue;
    if (m.id === stalker.id) continue;
    m.applyDamage(6);
    stolen++;
    if (stolen >= 2) break;
  }
  if (stolen > 0) {
    s.affinity += 2;
    say(player, "The stalker attacked " + stolen + " monster(s) nearby to steal their loot!");
  } else {
    say(player, "No monsters nearby to steal from.");
  }
}

function requestHugOrKill(player, stalker, s) {
  if (s.affinity >= HUG_THRESHOLD) {
    s.affinity += 3;
    player.playSound("mob.villager.idle");
    say(player, "The stalker hugs you warmly. <3 (affinity " + s.affinity + ")");
  } else {
    say(player, "The stalker lashes out! It attacks you! (needs affinity " + HUG_THRESHOLD + " for a hug)");
    player.applyDamage(4);
  }
}

// ---------------- Protect behavior (script driven) ----------------
const PROTECT_INTERVAL = 20; // ticks (1s)
system.runInterval(() => {
  for (const [stalkerId, info] of stalkers) {
    const stalker = world.getEntity(stalkerId);
    if (!stalker || !stalker.isValid) { stalkers.delete(stalkerId); continue; }
    const s = players.get(info.ownerId);
    if (!s) continue;

    // Follow: walk toward owner if far away
    if (s.followTarget === info.ownerId) {
      const owner = world.getEntity(info.ownerId);
      if (owner && owner.isValid) {
        const dist = Math.sqrt(
          (stalker.location.x - owner.location.x) ** 2 +
          (stalker.location.y - owner.location.y) ** 2 +
          (stalker.location.z - owner.location.z) ** 2
        );
        if (dist > 4) {
          try { stalker.teleport({
            x: owner.location.x + (Math.random() - 0.5) * 2,
            y: owner.location.y,
            z: owner.location.z + (Math.random() - 0.5) * 2
          }, { dimension: owner.dimension }); } catch {}
        }
      }
    }

    // Protect: hit monsters that get close to the owner
    if (s.protectTarget === info.ownerId) {
      const owner = world.getEntity(info.ownerId);
      if (owner && owner.isValid) {
        const threats = stalker.dimension.getEntities({ location: owner.location, maxDistance: 8 });
        for (const t of threats) {
          if (t.id === stalker.id) continue;
          if (!t.getComponent("minecraft:type_family")?.hasType("monster")) continue;
          t.applyDamage(5);
          try { t.applyKnockback(0, 0, 1.5, 0.4); } catch {}
          break; // one hit per second
        }
      }
    }
  }
}, PROTECT_INTERVAL);

// ---------------- Attacks: flip after 3 hits ----------------
const attackCounts = new Map(); // key: stalkerId + ":" + playerId -> count

world.afterEvents.entityHurt.subscribe((ev) => {
  const hurt = ev.hurtEntity;
  const source = ev.damageSource?.damagingEntity;
  if (!hurt || hurt.typeId !== STALKER_ID) return;
  if (!source || source.typeId !== "minecraft:player") return;

  const key = hurt.id + ":" + source.id;
  const n = (attackCounts.get(key) ?? 0) + 1;
  attackCounts.set(key, n);

  const s = stateFor(source);
  s.attacks = Math.max(s.attacks, n);

  if (n >= ATTACK_LIMIT) {
    // Hostile flip: delete the friendly state, make it chase the player
    players.get(source.id).mode = 0;
    players.get(source.id).followTarget = undefined;
    players.get(source.id).protectTarget = undefined;
    players.get(source.id).affinity = 0;
    // Convert into an aggressive attacker
    hurt.getComponent("minecraft:health").setCurrentValue(hurt.getComponent("minecraft:health").effectiveMax);
    hurt.dimension.spawnEntity("stalker:stalker_hostile", hurt.location);
    hurt.kill();
    say(source, "The stalker turns on you! It will hunt you now!");
  } else {
    s.affinity = Math.max(0, s.affinity - 2);
    say(source, "The stalker gets angry (" + n + "/" + ATTACK_LIMIT + " attacks). Affinity dropped.");
  }
});

// Hostile stalker: chases and attacks the player it hates
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    const s = players.get(p.id);
    if (!s || s.attacks < ATTACK_LIMIT) continue;
    // Find hostile stalker near the player and let it hit
    const hostiles = p.dimension.getEntities({ location: p.location, maxDistance: 20, type: "stalker:stalker_hostile" });
    for (const h of hostiles) {
      const dist = Math.sqrt(
        (h.location.x - p.location.x) ** 2 +
        (h.location.y - p.location.y) ** 2 +
        (h.location.z - p.location.z) ** 2
      );
      if (dist < 1.6) {
        p.applyDamage(3);
        say(p, "The stalker strikes!");
        break;
      }
    }
  }
}, 20);

console.log("[Stalker NPC] loaded");
