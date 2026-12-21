'use strict';
// A squadmate's brain: the same 20 Hz think and the same input fields as a
// glitched robot, but it walks to its slot beside and behind its leader.
function allyAI(r, dt) {
  const inp = r.input, lead = r.leader?.mech || Game.humans[0]?.mech;
  inp.boost = false; inp.attack = false;
  if (!lead) { inp.throttle = inp.turn = 0; return; }
  const [sx, sb] = SQUAD_SLOTS[r.ai.slot % SQUAD_SLOTS.length], h = lead.legHeading;
  // #270: its leader near a tower (byTower), or was within the last SQUAD_REJOIN s (rejoin): for the walk round the
  // leader's side (below)
  const byTower = Game.world && !!World.inTower(lead.pos.x, lead.pos.z, -SQUAD_TOWER_NEAR);
  r.ai.offTower = byTower ? 0 : (r.ai.offTower ?? Infinity) + dt;
  const rejoin = Game.world && r.ai.offTower < SQUAD_REJOIN;
  // #270: settled where it rocked (below), it stays put, facing the way its leader faces, until its leader walks on or
  // turns (its slot moves), or it's moved off the spot
  const hold = r.ai.hold;
  if (hold && (Math.hypot(lead.pos.x - hold.lx, lead.pos.z - hold.lz) > 1.5 || Math.abs(wrapAngle(h - hold.lh)) > 0.5 || Math.hypot(r.pos.x - hold.x, r.pos.z - hold.z) > 2)) {
    // (and on from a hold away from a tower, it walks round the leader's side for SQUAD_REJOIN s too (below): held in front
    // of player 1 out in the open, player 1 turning on 0.6 rad left it in front still, and it rocked and was held again,
    // 15 m off its slot. Decision (a): back in its slot once player 1 walks on or turns)
    r.ai.hold = null; if (!byTower) r.ai.offTower = 0;
  }
  if (r.ai.hold) { inp.throttle = 0; inp.turn = clamp(-wrapAngle(h - r.legHeading) * 2.5, -1, 1); inp.aimYaw = r.legHeading; r.ai.mode = 'idle'; return; }
  const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  let tx = lead.pos.x + rx * sx - fx * sb, tz = lead.pos.z + rz * sx - fz * sb;
  // #245: in the world, a slot that falls in a tower its leader isn't in moves in towards the leader until it's clear of
  // the tower's walls (it can't stand in there, and World.round leaves alone a tower its target is in); with the leader
  // right by the wall, all the way in to the leader. (Leaving out "right by" too left a Charger's slot in the tower with
  // player 1 3 m out from its wall: hand-back 2)
  // #262: with the leader in a tower, its slot comes in towards the leader until it's in that tower, clear of its walls
  // by as much (outside it, or in among its wall circles, it stood behind the wall from its leader)
  const pad = -(r.spec.radius + 1.5), lt = Game.world && World.inTower(lead.pos.x, lead.pos.z, 0);
  let pulled = false;
  for (let k = 0; Game.world && k < 12; k++) {
    if (lt) { if (World.inTower(tx, tz, -pad) === lt) break; }
    else if (!World.inTower(tx, tz, pad)) break;
    tx += (lead.pos.x - tx) / (12 - k); tz += (lead.pos.z - tz) / (12 - k); pulled = true;
  }
  // #262 (#284's review): one doorway for the squad. Outside its leader's tower, a mate gives the door to a squadmate
  // further in than it is (in the doorway, or just past it or in front of it) and waits at its own spot out in front of the
  // door (World.doorWait) instead, settled there. Every mate made for the one spot in front of the door, and the first one
  // in stopped in the doorway, so the later ones drove circles round that spot for good
  const wait = lt && !World.inTower(r.pos.x, r.pos.z, 0) && World.doorAhead(r, lt, Game.squad.filter((q) => q !== r && q.state === 'ally' && (q.leader?.mech || Game.humans[0]?.mech) === lead));
  // (its spot on the side of the door its slot is on, from where the leader faces, so it doesn't cross the doorway's lane)
  if (wait) { const side = Math.sign((sx || SQUAD_SLOTS[0][0]) * (rx * -lt.nz + rz * lt.nx)) || 1, w = World.doorWait(lt, r.ai.slot, r.spec.radius, side); tx = w.x; tz = w.z; pulled = false; }
  const dx = tx - r.pos.x, dz = tz - r.pos.z, dist = Math.hypot(dx, dz);
  // #304: where its leader last turned round (0.5 rad or more). Decision (a) lets it be parked off its slot after player 1
  // turns round, until player 1 moves 1.5 m. Walked on past that and still more than 6 m from its slot (far; the slot as
  // pulled in above, so a mate stuck behind player 1 in a doorway with its slot in the tower is as before), it isn't held
  // (below) and goes round its leader when its leader is in its way (r.ai.orbit, below): a Ninja left in front of player 1 by a tower door
  // after player 1 turned round and walked out rocked again at the next stop, still by the tower, and was held 12-14 m off
  let tn = r.ai.turnAt;
  if (!tn || Math.abs(wrapAngle(h - tn.h)) >= 0.5) tn = r.ai.turnAt = { x: lead.pos.x, z: lead.pos.z, h };
  const far = Game.world && dist > 6 && Math.hypot(lead.pos.x - tn.x, lead.pos.z - tn.z) > 1.5;
  // #304 (PR #309's reviews): the way it goes round its leader while far (r.ai.orbit, below), kept until it isn't far any
  // more or its leader walks on 1 m or turns 0.3 rad
  const ob0 = r.ai.orbit;
  if (ob0 && (!far || Math.hypot(lead.pos.x - ob0.lx, lead.pos.z - ob0.lz) > 1 || Math.abs(wrapAngle(h - ob0.lh)) > 0.3)) r.ai.orbit = null;
  // #245: a slot pulled in inside the back-off ring (the leader by a wall) can't be reached without coming nose to nose,
  // so follow pulled the mate in and back-off pushed it out for ever. At the ring with its pulled slot inside it, it's in
  // its slot. (Only a pulled slot: every other slot is as before, the meadow's included)
  // Not while it's more than 1.5 m inside a tower its leader isn't in: out of the door first (wayOut, below), or it went
  // idle in there (hand-back 2). On the doorstep it can stop: player 1 stood 3 m out from the door leaves no room past
  const ring = MECH.radius + r.spec.radius + 2.5, mt = Game.world && World.inTower(r.pos.x, r.pos.z, 0), stuckIn = !!mt && mt !== lt;
  const deep = stuckIn && World.inTower(r.pos.x, r.pos.z, 1.5) === mt;
  // #262: with the leader in a tower, only from in there or from in front of its door (not from behind its wall)
  const inLead = !lt || mt === lt || World.doorLined(r.pos.x, r.pos.z, lt, r.spec.radius);
  const atRing = pulled && !deep && inLead && Math.hypot(tx - lead.pos.x, tz - lead.pos.z) < ring && Math.hypot(lead.pos.x - r.pos.x, lead.pos.z - r.pos.z) < ring + 1;
  // #317: a slot pulled in off a tower's wall, its leader and itself outside every tower: within 3 m of it, it's in its slot.
  // By the wall, a Ninja came within 2-3 m of it and missed the 1.5 m ring; round's corner then sent it off 8-11 m and
  // back, round and round, settling only after 30-40 s or never (the slot is a stand-in by the wall already)
  // Only with the tower in its way there (World.round has a corner for it): stopped 3 m short with the way clear, the first
  // mate stood in the others' way, and a Charger went round them by the doorway for 17 s (PR #334's review)
  const near = pulled && !lt && !mt && dist < 3 && !!World.round(r, { pos: { x: tx, z: tz } });
  let err;
  if (dist < 1.5 || atRing || near) { inp.throttle = 0; err = wrapAngle(h - r.legHeading); r.ai.mode = 'idle'; }   // in its slot: face the way the leader faces
  else {
    // walk round the leader and the other squadmates, not through them
    const bodies = [{ x: lead.pos.x, z: lead.pos.z, r: MECH.radius + 1.5 }, ...Game.squad.filter((q) => q !== r).map((q) => ({ x: q.pos.x, z: q.pos.z, r: q.spec.radius + 0.5 }))];
    // #245: a tower between it and its slot: round it by a corner first (World.round, as a Bouncer chasing its foe does,
    // #231), and out of the door first from inside a tower its leader isn't in (World.wayOut). It steered straight at the
    // slot, so with the leader past a tower it stood behind the tower's wall
    // #262: its leader in a tower (its slot in there too, above): in at that tower's door (World.wayIn). round leaves alone a
    // tower its target is in, so it steered straight at the slot and pushed on the wall, turning back and forth
    let via = !Game.world ? null : stuckIn ? World.wayOut(r.pos.x, r.pos.z, r.spec.radius)
      : lt && !wait ? World.wayIn(r.pos.x, r.pos.z, lt, r.spec.radius) : World.round(r, { pos: { x: tx, z: tz } });
    // #270 (PR #294's review): just after its leader was near a tower (rejoin, not byTower: with the leader still near one, it
    // brought new rocking at the door in 3 of 144 cases), with the leader close and between it and its
    // slot: round the leader's side first, outside the back-off ring. Mates may stop in front of player 1 by a tower; player 1
    // turning round and walking on past one left it ahead with its slot behind player 1, out in the open, and it walked at
    // player 1, backed off at the ring and came on again for good (held there, before: 12 m off its slot)
    // #304 (PR #309's reviews): far (above), round its leader instead, on a circle just outside the back-off ring (r.ai.orbit),
    // when its way to its slot (or to round's corner of a tower) runs into its leader: a step at a time round the circle,
    // the way that's shorter unless the circle that way runs into a tower (then the other way; and if both do, the way whose
    // circle is clear of towers as far as where its way on would be clear), until its way on is clear of its leader (by
    // more than it took to start). The way round is kept (above), so it doesn't swap from one side to the
    // other as it goes. Walking round the side as just after a tower, worked out afresh each step, the spot by the leader's
    // side fell in front of the tower when player 1 stood a few metres out with its back to it: round's corner then took
    // it off the other way, and back, and it never settled (70 throttle flips in 120 s); or it came nose to nose with
    // player 1, backed off and came on again, 14 m off its slot. Not on its way out of or into a tower (wayOut, wayIn)
    let side = false, orbit = false;
    const touch = MECH.radius + r.spec.radius + 0.5;
    if (far && !stuckIn && !(lt && !wait)) {
      const g = via || { x: tx, z: tz }, ex = g.x - r.pos.x, ez = g.z - r.pos.z, ed = Math.hypot(ex, ez) || 1;
      const px = lead.pos.x - r.pos.x, pz = lead.pos.z - r.pos.z, along = (px * ex + pz * ez) / (ed * ed), cr = Math.abs(ex * pz - ez * px) / ed;
      let ob = r.ai.orbit;
      if (along > 0 && along < 1 && cr < touch + (ob ? 1.5 : 0.5)) {
        const R = ring + 1.5, am = Math.atan2(-px, -pz), d = wrapAngle(Math.atan2(g.x - lead.pos.x, g.z - lead.pos.z) - am);
        // (clear that way: no step round the circle in a tower all the way to the spot by the leader its way on points at;
        // or, failing both ways, (part) no step in a tower as far as the spot from where its way on is clear of its leader)
        const clear = (s, part) => { const span = s * d > 0 ? Math.abs(d) : 2 * Math.PI - Math.abs(d);
          for (let a = 0.3; a < span; a += 0.3) {
            const vx = lead.pos.x + Math.sin(am + s * a) * R, vz = lead.pos.z + Math.cos(am + s * a) * R;
            if (World.inTower(vx, vz, pad)) return false;
            if (!part) continue;
            const wx = g.x - vx, wz = g.z - vz, wd = Math.hypot(wx, wz) || 1, qx = lead.pos.x - vx, qz = lead.pos.z - vz, al = (qx * wx + qz * wz) / (wd * wd);
            if (!(al > 0 && al < 1 && Math.abs(wx * qz - wz * qx) / wd < touch + 1.5)) return true;
          }
          return true; };
        if (!ob) { const s0 = Math.sign(d) || Math.sign(sx) || 1, s = clear(s0) ? s0 : clear(-s0) ? -s0 : clear(s0, true) ? s0 : clear(-s0, true) ? -s0 : 0;
          if (s) ob = r.ai.orbit = { s, lx: lead.pos.x, lz: lead.pos.z, lh: h }; }
        if (ob) { const q = am + ob.s * 0.7; via = { x: lead.pos.x + Math.sin(q) * R, z: lead.pos.z + Math.cos(q) * R }; orbit = true; }
      } else if (ob) r.ai.orbit = null;
    }
    if (!orbit && rejoin && !byTower && !via) {
      const px = lead.pos.x - r.pos.x, pz = lead.pos.z - r.pos.z, along = (px * dx + pz * dz) / (dist * dist), cr = (dx * pz - dz * px) / dist;
      if (along > 0 && along < 1 && Math.abs(cr) < ring + 0.5 && Math.hypot(px, pz) < ring + 4) {
        const s = -Math.sign(cr) || Math.sign(sx) || 1;
        via = { x: lead.pos.x - dz / dist * s * (ring + 1.5), z: lead.pos.z + dx / dist * s * (ring + 1.5) }; side = true;
      }
    }
    const gx = via ? via.x - r.pos.x : dx, gz = via ? via.z - r.pos.z : dz;
    const raw = wrapAngle(Math.atan2(-gx, -gz) - r.legHeading);
    // (#304: going round its leader, not bent off it (the circle keeps clear of it); and turned the way it's going when that's
    // well off its nose, or when a squadmate or a wall bent it in at its leader: bent straight ahead, nose to nose with
    // player 1, it backed off and came on again for good)
    err = avoid(r, raw, via ? Math.hypot(gx, gz) : dist, orbit ? bodies.slice(1) : bodies, !via || side || orbit);   // (round's corner, not bent off the wall circles: #231)
    if (orbit) { const ox = lead.pos.x - r.pos.x, oz = lead.pos.z - r.pos.z, oh = r.legHeading + err, ux = -Math.sin(oh), uz = -Math.cos(oh);
      if (Math.abs(raw) > 1.2 || (ox * ux + oz * uz > 0 && Math.abs(ox * uz - oz * ux) < touch && Math.hypot(ox, oz) < ring + 1)) err = raw; }
    // #262: off to its spot by the door, it turns that way first. Facing in at the door, the door's wall circles, player 1
    // and the mate in the doorway bent it straight back in, so it pushed in at player 1 and backed off for good
    if (wait && Math.abs(raw) > 1.2) err = raw;
    inp.throttle = Math.abs(err) > 1.3 ? 0.2 : clamp(dist / 6, 0.25, 1);
    inp.boost = dist > 14 && Math.abs(err) < 0.4;                        // sprint to catch up
    // nose to nose with the leader: back off instead of shoving the mech. (On its way out of a tower, only when it's about
    // to touch: the back-off ring held it 3-4 m inside the door behind player 1 standing just out of it, hand-back 2. #262:
    // nor on its way to its spot by the door, past player 1 standing just inside it: it went forward and back for good)
    const lx = lead.pos.x - r.pos.x, lz = lead.pos.z - r.pos.z, ld = Math.hypot(lx, lz) || 1;
    // #270: in the world, between touching and the back-off ring, only when the way it's steering runs into the leader: its
    // way to its slot passing beside the leader, it backed off at the ring, came on again and backed off for good
    // (anywhere in the world, as settling below: Daniel's decision (a), 2026-12-03. The meadow is as before)
    const hd = r.legHeading + err, ux = -Math.sin(hd), uz = -Math.cos(hd);
    const into = !Game.world || ld < touch || (lx * ux + lz * uz > 0 && Math.abs(lx * uz - lz * ux) < touch);
    if (ld < (stuckIn || wait ? touch : ring) && into && (-lx * Math.sin(r.legHeading) - lz * Math.cos(r.legHeading)) / ld > 0.3) { inp.throttle = -0.6; inp.boost = false; }
    r.ai.mode = 'follow';
    // #270: by a tower, with its leader standing still, follow and back off could take turns for good: pushing past a
    // leader standing in the doorway it was stuck behind, or at the back-off ring with its way to its slot past the leader,
    // forward and back 20-60 times in 20 s. Its throttle flipped between forward and back 4 times in any 8 s while its leader
    // stayed put (not 1 m on, not turned) and it stayed within 3.5 m: it settles there (r.ai.hold, above). Anywhere in the
    // world, out in the open too, where the same rocking came after player 1 turned round: Daniel's decision (a), 2026-12-03.
    // There it may be held in front of player 1 or on the wrong side until player 1 walks on 1.5 m or turns 0.5 rad. (The
    // meadow is as before). Not while it walks round player 1's side just after a tower, or after a hold out in the open
    // (rejoin, away from a tower): held then, a mate still working round player 1 after a walk out of a tower was parked
    // 5-12 m off its slot with player 1 8 m on (3 of 392 walk-on legs; finding 1 of PR #294's first review again)
    if (Game.world && !(rejoin && !byTower) && !far) {
      let k = r.ai.rock;
      if (!k || Math.hypot(lead.pos.x - k.lx, lead.pos.z - k.lz) > 1 || Math.abs(wrapAngle(h - k.lh)) > 0.3 || Math.hypot(r.pos.x - k.x, r.pos.z - k.z) > 3.5)
        k = r.ai.rock = { t: 0, f: [], last: 0, x: r.pos.x, z: r.pos.z, lx: lead.pos.x, lz: lead.pos.z, lh: h };
      const sg = inp.throttle > 0.05 ? 1 : inp.throttle < -0.05 ? -1 : 0;
      k.t += dt; if (sg && k.last && sg !== k.last) k.f.push(k.t); if (sg) k.last = sg;
      while (k.f.length && k.f[0] < k.t - 8) k.f.shift();
      if (k.f.length >= 4) { r.ai.hold = { x: r.pos.x, z: r.pos.z, lx: lead.pos.x, lz: lead.pos.z, lh: h }; r.ai.rock = null; inp.throttle = 0; inp.boost = false; r.ai.mode = 'idle'; }
    } else r.ai.rock = null;
  }
  inp.turn = clamp(-err * 2.5, -1, 1);
  inp.aimYaw = r.legHeading;
}

// The Sniper's tell: its eye stutters in pairs (blink-blink, pause), twice as fast while
// it aims, and every so often a pair drops out
function stutterGlow(r, dt, hot) {
  const P = hot ? 0.45 : 0.9, u = (r.t % P) / P, cyc = Math.floor(r.t / P);
  const skip = (cyc * 7919 + r.id * 104729) % 5 === 0;
  r.glow = !skip && (u < 0.12 || (u > 0.24 && u < 0.36)) ? (hot ? 6.5 : 4.5) : 0.05;
}

// Each type's own animation on top of the shared walk. mode: its ai mode, or 'down' / 'repair'.
function chargerPose(r, md, dt, mode) {
  if (mode === 'windup') md.legs[0].hip.rotation.x = Math.sin(r.t * 16) * 0.6;   // paws the ground
  const pose = mode === 'windup' ? [-0.35, 0.12, 0] : mode === 'charge' ? [-0.15, 0.1, 0] : mode === 'down' || mode === 'repair' ? [-0.9, 0.18, 0.32] : [0, 0, 0];
  md.body.position.y = damp(md.body.position.y, pose[0], 8, dt);
  md.body.rotation.x = damp(md.body.rotation.x, pose[1], 8, dt);
  md.body.rotation.z = damp(md.body.rotation.z, pose[2], 4, dt);
}
// The Sniper: the head turns to its aim; powered down, its stilts fold. While it aims, the
// laser runs out to the target, red and shaking when glitched, steady cyan in the squad.
function sniperPose(r, md, dt, mode) {
  md.head.rotation.y = wrapAngle(r.torsoYaw - r.legHeading);
  const down = mode === 'down' || mode === 'repair';
  md.body.position.y = damp(md.body.position.y, down ? -2.3 : 0, 6, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.25 : 0, 6, dt);
  const t = !down && r.ai.aimT > 0 ? r.ai.aimAt : null;
  md.laser.visible = !!t;
  if (!t) return;
  const ty = aimPoint(t).y, d = Math.hypot(t.pos.x - r.pos.x, t.pos.z - r.pos.z), g = r.state === 'glitched';
  md.laser.scale.z = Math.max(1, d - 3);
  md.laser.rotation.x = Math.atan2(ty - (r.pos.y + 5.25), Math.max(1, d - 3));
  md.laser.rotation.y = g ? (Math.random() - 0.5) * 0.04 : 0;
  md.laserMat.color.setRGB(g ? 3 : 0.4, g ? 0.3 : 2.6, g ? 0.6 : 3);
  md.laserMat.opacity = 0.45 + 0.45 * Math.sin(r.t * 30) ** 2;
}
// A drone: rotors spin (and sputter in a lurch), it tips into its flight, and lies tilted when down
function dronePose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  const spin = down ? 0 : r.sputter > 0 ? 6 + Math.random() * 20 : 45;
  for (const p of md.rotors) p.rotation.y += spin * dt;
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0 : -clamp(r.speed / r.spec.topSpeed, -1, 1) * 0.35, 6, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.5 : 0, 6, dt);
}
// The Bouncer: the spring squashes to crouch and land, stretches on the way up, and its
// walk is a run of little hops. In the air it flips once per hop.
function bouncerPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair', A = r.air;
  const sq = down ? 0.35 : mode === 'crouch' ? 0.45 : A ? (A.u < 0.5 ? 1.35 : 1.35 - (A.u - 0.5) * 1.2) : mode === 'land' ? 0.6
    : 0.85 + 0.25 * Math.abs(Math.sin(r.phase));
  md.springK = damp(md.springK ?? 1, sq, 14, dt);
  md.spring.scale.y = md.springK; md.top.position.y = 1.5 * md.springK;
  const walk = !A && !down && mode !== 'crouch' && mode !== 'land' ? Math.abs(Math.sin(r.phase)) * 0.5 * clamp(Math.abs(r.speed) / r.spec.topSpeed, 0, 1) : 0;
  md.body.position.y = walk;
  md.top.rotation.x = A ? -Math.min(A.u, 1) * Math.PI * 2 : damp(wrapAngle(md.top.rotation.x), 0, 10, dt);
  md.top.rotation.z = damp(md.top.rotation.z, down ? 0.5 : 0, 6, dt);
}

// #120: the Ninja crouches and its blades shiver while it tells, leans hard into a dash, swings a leg up for each kick
// (r.kickT: a kick just thrown, kept as the pose's own clock) and slumps when it's down; a minion wobbles as it winds up
function ninjaPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.kickT = Math.max(0, (r.kickT || 0) - dt);
  md.body.position.y = damp(md.body.position.y, down ? -1.0 : mode === 'tell' ? -0.3 : 0, 10, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.3 : mode === 'dash' ? -0.5 : 0, 12, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.45 : 0, 6, dt);
  for (const b of md.blades) b.rotation.x = mode === 'tell' ? Math.sin(r.t * 40) * 0.25 : 0;
  if (md.gl) {
    // #124: the model: its walk and run (a dash is a run), its GUARD crouch while it tells, and each kick its KICK from
    // the chamber to the hit key (kickT), the other leg every other kick
    const P = MODEL_POSES.ninja; let tgt, k = 12;
    if (down) tgt = P.stance;
    else if (r.kickT > 0) { tgt = tlAt(P.tl.KICK, 0.15 + 0.3 * (1 - r.kickT / 0.22)); if ((r.nj?.tries ?? r.fl?.kicks ?? 0) % 2) tgt = pmirror(tgt); k = 30; }
    else if (mode === 'tell') { tgt = P.guard; k = 20; }
    else tgt = modelGait(r, P, mode === 'dash' ? 1 : undefined);
    modelPose(md, tgt, k, dt);
  } else if (r.kickT > 0 && !down) md.legs[(r.nj?.tries ?? r.fl?.kicks ?? 0) % 2].hip.rotation.x = 1.35 * Math.sin(Math.PI * r.kickT / 0.22);
}
function minionPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.kickT = Math.max(0, (r.kickT || 0) - dt);
  md.body.position.y = damp(md.body.position.y, down ? -0.5 : 0, 10, dt);
  md.body.rotation.z = down ? damp(md.body.rotation.z, 0.5, 6, dt) : mode === 'windup' ? Math.sin(r.t * 26) * 0.22 : damp(md.body.rotation.z, 0, 10, dt);
  if (md.gl) {
    // #124: the Sprinter model: its walk and run; through the wind-up (it still wobbles) its kick leg draws back to KICK's
    // chamber, and the kick goes from there to the hit key (kickT)
    const P = MODEL_POSES.minion; let tgt, k = 12;
    if (down) tgt = P.stance;
    else if (r.kickT > 0) { tgt = tlAt(P.tl.KICK, 0.12 + 0.28 * (1 - r.kickT / 0.22)); k = 30; }
    else if (mode === 'windup') { tgt = tlAt(P.tl.KICK, 0.12 * clamp(1 - r.ai.t / NINJA.minion.windup, 0, 1)); k = 20; }
    else tgt = modelGait(r, P);
    modelPose(md, tgt, k, dt);
  } else if (r.kickT > 0 && !down) md.legs[0].hip.rotation.x = 1.2 * Math.sin(Math.PI * r.kickT / 0.22);
}

