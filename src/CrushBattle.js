import * as THREE from 'three';
import { BALANCE, TRAIT_TYPES } from './Config.js';

export class CrushBattleManager {
  constructor(uiManager, soundManager, onCameraShake) {
    this.ui = uiManager;
    this.sound = soundManager;
    this.onShake = onCameraShake;
    this.towers = []; // { slot, members: [tier1_bottom, tier2, tier3?], gauge: 50, bounceTime: 0 }
  }

  reset() {
    this.towers = [];
  }

  hasActivePlayerBattle(player) {
    return this.towers.some((t) => t.members.includes(player));
  }

  getActiveTowers() {
    return this.towers;
  }

  getTowerByPassenger(p) {
    return this.towers.find((t) => t.members.includes(p)) || null;
  }

  tryMountSeat(attacker, slot) {
    if (!attacker || !slot || slot.isBlocked || !slot.occupant) return false;
    if (attacker.seatSlot || attacker.inCrushTower || attacker.stunTimer > 0 || attacker.isExhausted) {
      return false;
    }

    let tower = this.towers.find((t) => t.slot === slot);
    if (tower) {
      if (tower.members.length >= 3) return false; // Max 3-tier human tower
      tower.members.push(attacker);
    } else {
      const defender = slot.occupant;
      defender.inCrushTower = true;
      tower = {
        slot,
        members: [defender, attacker],
        gauge: 50,
        bounceTime: 0,
      };
      this.towers.push(tower);
    }

    attacker.inCrushTower = true;
    attacker.isHoldingStrap = false;
    attacker.velocity.set(0, 0, 0);
    if (this.sound) this.sound.playHit();
    if (this.onShake) this.onShake(0.32);

    const tierLabel = tower.members.length === 3 ? '3단 인간탑 합체!!' : '무릎 위 침공!!';
    this.ui.spawnFloatingText(attacker, tierLabel, 'danger', 1.2);
    return true;
  }

  mashSpace(passenger) {
    const tower = this.getTowerByPassenger(passenger);
    if (!tower) return false;

    const isDefender = tower.members[0] === passenger;
    const gymMult = passenger.trait.id === TRAIT_TYPES.GYMBRO ? 1.6 : 1.0;
    const power = BALANCE.CRUSH_MASH_POWER * (0.7 + passenger.trait.mass * 0.35) * gymMult;

    if (isDefender) {
      tower.gauge = Math.max(0, tower.gauge - power * 1.08);
    } else {
      tower.gauge = Math.min(100, tower.gauge + power);
    }

    tower.bounceTime += 1.4;
    if (this.sound) this.sound.playHit();
    if (this.onShake && passenger.isPlayer) this.onShake(0.14);
    return true;
  }

  onEmergencyBrake() {
    // During emergency brake, all 2nd & 3rd tier riders tumble off into the aisle!
    for (let i = this.towers.length - 1; i >= 0; i--) {
      const t = this.towers[i];
      const defender = t.members[0];
      defender.inCrushTower = false;

      for (let k = 1; k < t.members.length; k++) {
        const rider = t.members[k];
        rider.inCrushTower = false;
        rider.position.set(t.slot.standFrontPos.x + (k - 1.5) * 0.4, 0, t.slot.standFrontPos.z + 0.3);
        rider.velocity.set((Math.random() - 0.5) * 8, 0, 3.8);
        rider.stunTimer = 1.8;
        this.ui.spawnFloatingText(rider, '급정거 와르르!!', 'warn', 1.3);
      }
      this.towers.splice(i, 1);
    }
  }

  update(dt) {
    for (let i = this.towers.length - 1; i >= 0; i--) {
      const t = this.towers[i];
      const defender = t.members[0];

      // Cleanup if defender left seat or eliminated
      if (!defender || defender.isEliminated || defender.seatSlot !== t.slot || t.members.length < 2) {
        this._dissolveTower(i);
        continue;
      }

      t.bounceTime += dt * 15;

      // 1. Elder Respect Counter-Rule: Young attacker on Elder gets +45 stress/sec and pops off!
      if (defender.trait.id === TRAIT_TYPES.ELDER) {
        for (let k = t.members.length - 1; k >= 1; k--) {
          const att = t.members[k];
          if (att.trait.id !== TRAIT_TYPES.ELDER) {
            att.stress = Math.min(100, att.stress + BALANCE.CRUSH_ELDER_STRESS * dt);
            if (att.stress >= 98) {
              att.stress = 35;
              att.stamina = Math.max(0, att.stamina - 18);
              att.inCrushTower = false;
              att.stunTimer = 2.2;
              att.position.set(t.slot.standFrontPos.x, 0, t.slot.standFrontPos.z + 0.35);
              att.velocity.set((Math.random() - 0.5) * 4, 0, 5.2);
              this.ui.spawnFloatingText(att, '패륜 양심 가책!!', 'danger', 1.5);
              t.members.splice(k, 1);
            }
          }
        }
        if (t.members.length < 2) {
          defender.inCrushTower = false;
          this.towers.splice(i, 1);
          continue;
        }
      }

      // 2. Weight ratio & 3-tier super-crush multiplier
      const upperMass = t.members.slice(1).reduce((acc, m) => {
        const gm = m.trait.id === TRAIT_TYPES.GYMBRO ? 1.6 : 1.0;
        return acc + m.trait.mass * gm;
      }, 0);
      const defMass = defender.trait.mass * (defender.trait.id === TRAIT_TYPES.GYMBRO ? 1.5 : 1.0);

      if (t.members.length >= 3 && upperMass > defMass * 2.2) {
        t.gauge = Math.min(100, t.gauge + 26.0 * dt);
      } else {
        t.gauge = THREE.MathUtils.clamp(t.gauge + (upperMass - defMass) * 5.5 * dt, 0, 100);
      }

      // AI bots in tower auto-mash Space competitively
      for (let k = 0; k < t.members.length; k++) {
        const m = t.members[k];
        if (!m.isPlayer && !m.isEliminated) {
          const mashRate = m.isCompetitor ? 5.6 : 4.2;
          if (Math.random() < mashRate * dt) this.mashSpace(m);
        }
      }

      // 3. Position stacking & hugging/thrashing bounce visuals
      const yaw = t.slot.facingYaw ?? 0;
      const dirZ = Math.cos(yaw);
      for (let k = 1; k < t.members.length; k++) {
        const rider = t.members[k];
        const bounce = Math.abs(Math.sin(t.bounceTime + k)) * 0.14;
        rider.position.set(t.slot.position.x, k * 0.48 + bounce, t.slot.position.z + dirZ * (0.1 + k * 0.04));
        rider.facingAngle = yaw + Math.sin(t.bounceTime * 1.4 + k) * 0.22;
      }
      defender.squashRatio = THREE.MathUtils.lerp(1.0, 0.55, t.gauge / 100);

      // 4. Win / Loss Resolution
      if (t.gauge >= 100) {
        this._resolveCrushSuccess(i);
      } else if (t.gauge <= 0) {
        this._resolveDefenseSuccess(i);
      }
    }
  }

  _resolveCrushSuccess(idx) {
    const t = this.towers[idx];
    const slot = t.slot;
    const victim = t.members[0];
    const winner = t.members[1];
    const tier3 = t.members[2] || null;

    if (this.sound) this.sound.playSquash();
    if (this.onShake) this.onShake(0.65);

    // Flatten 1st floor character (Y scale 0.3) + stamina 0 knockout into aisle!
    victim.inCrushTower = false;
    victim.squashRatio = 0.3;
    victim.squashRecoverTimer = 4.5;
    victim.stamina = 0;
    victim.isExhausted = true;
    victim.standUp(0.88, 4.2);
    this.ui.spawnFloatingText(victim, '납작 압사!!', 'danger', 1.8);

    // 2nd floor takes the seat!
    winner.inCrushTower = false;
    winner.position.y = 0;
    if (!winner.sitOnSeat(slot)) {
      winner.position.set(slot.standFrontPos.x, 0, slot.standFrontPos.z);
    }

    if (tier3) {
      tier3.inCrushTower = false;
      tier3.position.set(slot.standFrontPos.x + 0.35, 0, slot.standFrontPos.z + 0.25);
      tier3.velocity.set(2.2, 0, 2.5);
    }

    this.towers.splice(idx, 1);
  }

  _resolveDefenseSuccess(idx) {
    const t = this.towers[idx];
    const defender = t.members[0];
    defender.inCrushTower = false;
    defender.squashRatio = 1.0;
    this.ui.spawnFloatingText(defender, '철벽 방어!!', 'normal', 1.3);

    if (this.sound) this.sound.playHit();
    if (this.onShake) this.onShake(0.42);

    for (let k = 1; k < t.members.length; k++) {
      const att = t.members[k];
      att.inCrushTower = false;
      att.stamina = Math.max(0, att.stamina - 15);
      att.stunTimer = 2.5;
      att.position.set(t.slot.standFrontPos.x + (k - 1.5) * 0.35, 0, t.slot.standFrontPos.z + 0.3);
      att.velocity.set((Math.random() - 0.5) * 5.5, 0, 5.8);
      this.ui.spawnFloatingText(att, '튕겨남! (-15)', 'warn', 1.3);
    }
    this.towers.splice(idx, 1);
  }

  _dissolveTower(idx) {
    const t = this.towers[idx];
    for (const m of t.members) {
      m.inCrushTower = false;
      m.squashRatio = 1.0;
      if (!m.seatSlot) m.position.y = 0;
    }
    this.towers.splice(idx, 1);
  }
}
