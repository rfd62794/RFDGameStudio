// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// The ant colony rules, from the owner's own Ant Sim Redux (RFDGameStudio examples/antsim-redux, MIT, same author), bundled by tools/build-vendor.mjs. Do not edit by hand:
// test/vendor.test.mjs checks the hash in PROVENANCE.json. The only change to the rules is that every Math.random is the settable source below (setRandom), so a seeded
// generator can drive them; with nothing set it is Math.random, as before. No DOM, no timers, no network in here.
let __antRandom = Math.random;
/** use this function as the one source of randomness for every rule (call with a seeded rng(seed) from agents/lib/logic/rng.js); setRandom() with nothing restores Math.random */
export function setRandom(f) { __antRandom = typeof f === "function" ? f : Math.random; }
/** one draw from the current source (the ported tests use it where they used Math.random) */
export function random() { return __antRandom(); }
// from src/pheromones.ts
var PheromoneGrid = class {
  constructor(config) {
    this.config = config;
    this.cellSize = config.cellSize;
    this.cols = Math.ceil(config.width / config.cellSize);
    this.rows = Math.ceil(config.height / config.cellSize);
    this.grid = new Float32Array(this.cols * this.rows);
  }
  getIndex(col, row) {
    return row * this.cols + col;
  }
  getCellCoords(x, y) {
    const col = Math.floor(x / this.cellSize);
    const row = Math.floor(y / this.cellSize);
    return {
      col: Math.max(0, Math.min(this.cols - 1, col)),
      row: Math.max(0, Math.min(this.rows - 1, row))
    };
  }
  deposit(x, y, amount = this.config.emitStrength) {
    const { col, row } = this.getCellCoords(x, y);
    const idx = this.getIndex(col, row);
    const current = this.grid[idx];
    this.grid[idx] = Math.min(this.config.maxCellStrength, current + amount);
  }
  decay() {
    const decayFactor = 1 - this.config.decayRate;
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] > 1e-4) {
        this.grid[i] *= decayFactor;
        if (this.grid[i] < 1e-4) {
          this.grid[i] = 0;
        }
      } else {
        this.grid[i] = 0;
      }
    }
  }
  getStrength(x, y) {
    const { col, row } = this.getCellCoords(x, y);
    return this.grid[this.getIndex(col, row)];
  }
  /**
   * Find the neighbor cell with highest weighted pheromone concentration above threshold.
   * Widened to 5x5 search grid with velocity directional alignment weighting.
   * Returns a target position (x, y) or null if none found above threshold.
   */
  findStrongestNeighbor(x, y, currentVx, currentVy) {
    const { col, row } = this.getCellCoords(x, y);
    const speed = Math.hypot(currentVx, currentVy);
    const hasVelocity = speed > 1e-3;
    const headingX = hasVelocity ? currentVx / speed : 0;
    const headingY = hasVelocity ? currentVy / speed : 0;
    let bestScore = -1;
    let bestRawStrength = 0;
    let bestCol = -1;
    let bestRow = -1;
    for (let dRow = -2; dRow <= 2; dRow++) {
      for (let dCol = -2; dCol <= 2; dCol++) {
        if (dRow === 0 && dCol === 0) continue;
        const nc = col + dCol;
        const nr = row + dRow;
        if (nc >= 0 && nc < this.cols && nr >= 0 && nr < this.rows) {
          const rawVal = this.grid[this.getIndex(nc, nr)];
          if (rawVal >= this.config.followThreshold) {
            let score = rawVal;
            if (hasVelocity) {
              const targetX = (nc + 0.5) * this.cellSize;
              const targetY = (nr + 0.5) * this.cellSize;
              const dx = targetX - x;
              const dy = targetY - y;
              const dist = Math.hypot(dx, dy);
              if (dist > 1e-4) {
                const dirX = dx / dist;
                const dirY = dy / dist;
                const cosAngle = dirX * headingX + dirY * headingY;
                const alignmentFactor = 0.3 + 0.7 * ((cosAngle + 1) / 2);
                score = rawVal * alignmentFactor;
              }
            }
            if (score > bestScore) {
              bestScore = score;
              bestRawStrength = rawVal;
              bestCol = nc;
              bestRow = nr;
            }
          }
        }
      }
    }
    if (bestCol !== -1 && bestRow !== -1) {
      const targetX = (bestCol + 0.5) * this.cellSize;
      const targetY = (bestRow + 0.5) * this.cellSize;
      return { targetX, targetY, strength: bestRawStrength };
    }
    return null;
  }
  clear() {
    this.grid.fill(0);
  }
};

// from src/tunnel_network.ts
var TunnelNetwork = class {
  constructor(config) {
    this.config = config;
  }
  initChambersAndTunnels(colony) {
    const cx = this.config.width / 2;
    const sy = colony.surfaceY;
    const dir = colony.direction;
    colony.chambers = [
      {
        id: 1,
        name: "Granary Storage",
        chamberType: "storage",
        x: cx - 200,
        y: sy + dir * 140,
        width: 100,
        height: 70
      },
      {
        id: 2,
        name: "Nursery",
        chamberType: "nursery",
        x: cx,
        y: sy + dir * 140,
        width: 110,
        height: 75
      },
      {
        id: 3,
        name: "Royal Chamber",
        chamberType: "queen",
        x: cx + 200,
        y: sy + dir * 140,
        width: 100,
        height: 70
      }
    ];
    const queenChamber = colony.chambers.find((c) => c.chamberType === "queen") || colony.chambers[2];
    colony.queen = {
      x: queenChamber.x,
      y: queenChamber.y,
      radius: 18,
      queenHealth: 1,
      isDead: false,
      zeroHealthElapsedSeconds: 0
    };
    const entranceWaypoint = { x: cx, y: sy };
    const storageCenter = { x: colony.chambers[0].x, y: colony.chambers[0].y };
    const nurseryCenter = { x: colony.chambers[1].x, y: colony.chambers[1].y };
    const queenCenter = { x: colony.chambers[2].x, y: colony.chambers[2].y };
    colony.tunnels = [
      {
        id: 1,
        chamberAId: 0,
        chamberBId: 1,
        waypoints: [
          entranceWaypoint,
          { x: cx - 100, y: sy + dir * 70 },
          storageCenter
        ]
      },
      {
        id: 2,
        chamberAId: 1,
        chamberBId: 2,
        waypoints: [
          storageCenter,
          { x: cx - 100, y: sy + dir * 140 },
          nurseryCenter
        ]
      },
      {
        id: 3,
        chamberAId: 2,
        chamberBId: 3,
        waypoints: [
          nurseryCenter,
          { x: cx + 100, y: sy + dir * 140 },
          queenCenter
        ]
      }
    ];
  }
  selectFoodReturnChamber(queenHealth, colony) {
    const qHealth = queenHealth !== void 0 ? queenHealth : colony.queen.queenHealth;
    if (colony.queen.isDead) {
      const storagePull2 = 1;
      const nurseryEggs2 = colony.eggs.filter((e) => e.state === "nursery");
      let nurseryPull2 = 0;
      if (nurseryEggs2.length > 0) {
        const candidate = nurseryEggs2.find((e) => e.isRoyalCandidate);
        if (candidate) {
          const clampedCare = Math.min(1, Math.max(0, candidate.careLevel ?? 1));
          nurseryPull2 = (1 - clampedCare) * 6 + 3;
        } else {
          const minCare = Math.min(...nurseryEggs2.map((e) => e.careLevel ?? 1));
          const clampedCare = Math.min(1, Math.max(0, minCare));
          nurseryPull2 = (1 - clampedCare) * 3 + 0.1;
        }
      }
      const total2 = nurseryPull2 + storagePull2;
      if (__antRandom() * total2 < nurseryPull2) {
        return 2;
      }
      return 1;
    }
    const clampedHealth = Math.min(1, Math.max(0, qHealth));
    const queenPull = (1 - clampedHealth) * 8 + 0.1;
    const storagePull = 1;
    const nurseryEggs = colony.eggs.filter((e) => e.state === "nursery");
    let nurseryPull = 0;
    if (nurseryEggs.length > 0) {
      const candidate = nurseryEggs.find((e) => e.isRoyalCandidate);
      if (candidate) {
        const clampedCare = Math.min(1, Math.max(0, candidate.careLevel ?? 1));
        nurseryPull = (1 - clampedCare) * 5 + 2;
      } else {
        const minCare = Math.min(...nurseryEggs.map((e) => e.careLevel ?? 1));
        const clampedCare = Math.min(1, Math.max(0, minCare));
        nurseryPull = (1 - clampedCare) * 3 + 0.1;
      }
    }
    const total = queenPull + nurseryPull + storagePull;
    const rand = __antRandom() * total;
    if (rand < queenPull) {
      return 3;
    } else if (rand < queenPull + nurseryPull) {
      return 2;
    }
    return 1;
  }
  getDigFacePosition(progressFraction, colony) {
    const cx = this.config.width / 2;
    const sy = colony.surfaceY;
    const dir = colony.direction;
    const storage = { x: cx - 200, y: sy + dir * 140 };
    const midpoint = { x: cx - 100, y: sy + dir * 70 };
    const entrance = { x: cx, y: sy };
    const len1 = Math.hypot(midpoint.x - storage.x, midpoint.y - storage.y);
    const len2 = Math.hypot(entrance.x - midpoint.x, entrance.y - midpoint.y);
    const totalLen = len1 + len2;
    const p = Math.min(1, Math.max(0, progressFraction));
    const d = p * totalLen;
    if (d <= len1) {
      const t = len1 > 0 ? d / len1 : 0;
      return {
        x: storage.x + t * (midpoint.x - storage.x),
        y: storage.y + t * (midpoint.y - storage.y)
      };
    } else {
      const t = len2 > 0 ? (d - len1) / len2 : 0;
      return {
        x: midpoint.x + t * (entrance.x - midpoint.x),
        y: midpoint.y + t * (entrance.y - midpoint.y)
      };
    }
  }
  getExcavatedTunnelWaypoints(progressFraction, colony) {
    const cx = this.config.width / 2;
    const sy = colony.surfaceY;
    const dir = colony.direction;
    const storage = { x: cx - 200, y: sy + dir * 140 };
    const midpoint = { x: cx - 100, y: sy + dir * 70 };
    const entrance = { x: cx, y: sy };
    const digFace = this.getDigFacePosition(progressFraction, colony);
    const len1 = Math.hypot(midpoint.x - storage.x, midpoint.y - storage.y);
    const totalLen = len1 + Math.hypot(entrance.x - midpoint.x, entrance.y - midpoint.y);
    const d = Math.min(1, Math.max(0, progressFraction)) * totalLen;
    if (d <= len1) {
      return [storage, digFace];
    } else {
      return [storage, midpoint, digFace];
    }
  }
  getTunnelWaypoints(fromChamberId, toChamberId, colony) {
    if (!colony.nest.tunnelDug && (fromChamberId === 0 || toChamberId === 0)) {
      return [];
    }
    if (fromChamberId === toChamberId) {
      return [];
    }
    const visited = /* @__PURE__ */ new Set();
    const queue = [{ chamberId: fromChamberId, path: [] }];
    visited.add(fromChamberId);
    let foundPath = null;
    while (queue.length > 0) {
      const current = queue.shift();
      if (current.chamberId === toChamberId) {
        foundPath = current.path;
        break;
      }
      for (const tunnel of colony.tunnels) {
        let nextId = null;
        let forward = true;
        if (tunnel.chamberAId === current.chamberId) {
          nextId = tunnel.chamberBId;
          forward = true;
        } else if (tunnel.chamberBId === current.chamberId) {
          nextId = tunnel.chamberAId;
          forward = false;
        }
        if (nextId !== null && !visited.has(nextId)) {
          visited.add(nextId);
          queue.push({
            chamberId: nextId,
            path: [...current.path, { tunnel, forward }]
          });
        }
      }
    }
    if (foundPath) {
      const waypoints = [];
      for (let i = 0; i < foundPath.length; i++) {
        const step = foundPath[i];
        const stepWaypoints = step.forward ? step.tunnel.waypoints : [...step.tunnel.waypoints].reverse();
        if (i === 0) {
          waypoints.push(...stepWaypoints);
        } else {
          waypoints.push(...stepWaypoints.slice(1));
        }
      }
      return waypoints;
    }
    return [
      { x: colony.nest.x, y: colony.surfaceY },
      { x: colony.chambers[0]?.x ?? colony.nest.x - 200, y: colony.chambers[0]?.y ?? colony.surfaceY + colony.direction * 140 }
    ];
  }
  setAntWaypointPath(ant, fromChamberId, toChamberId, colony) {
    const path = this.getTunnelWaypoints(fromChamberId, toChamberId, colony);
    if (path && path.length > 0) {
      ant.waypointPath = path;
      ant.waypointIndex = 0;
    } else {
      ant.waypointPath = void 0;
      ant.waypointIndex = 0;
    }
  }
  isPointInUndergroundFootprint(px, py, colony) {
    for (const chamber of colony.chambers) {
      const minX = chamber.x - chamber.width / 2;
      const maxX = chamber.x + chamber.width / 2;
      const minY = chamber.y - chamber.height / 2;
      const maxY = chamber.y + chamber.height / 2;
      if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
        return true;
      }
    }
    const CORRIDOR_RADIUS = 12;
    for (const tunnel of colony.tunnels) {
      let waypoints;
      if (tunnel.chamberAId === 0 || tunnel.chamberBId === 0 || tunnel.id === 1) {
        if (!colony.nest.tunnelDug) {
          waypoints = this.getExcavatedTunnelWaypoints(colony.nest.tunnelDugProgress || 0, colony);
        } else {
          waypoints = tunnel.waypoints;
        }
      } else {
        waypoints = tunnel.waypoints;
      }
      for (let i = 0; i < waypoints.length - 1; i++) {
        const p1 = waypoints[i];
        const p2 = waypoints[i + 1];
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const lenSq = dx * dx + dy * dy;
        let projX;
        let projY;
        if (lenSq === 0) {
          projX = p1.x;
          projY = p1.y;
        } else {
          const t = Math.max(0, Math.min(1, ((px - p1.x) * dx + (py - p1.y) * dy) / lenSq));
          projX = p1.x + t * dx;
          projY = p1.y + t * dy;
        }
        const distToSeg = Math.hypot(px - projX, py - projY);
        if (distToSeg <= CORRIDOR_RADIUS) {
          return true;
        }
      }
    }
    return false;
  }
  enforceUndergroundBoundary(ant, colony, enemyColony) {
    const isExemptInfiltrator = (ant.currentAction === "infiltrate" || ant.currentAction === "smuggle_home") && enemyColony !== void 0;
    if (!isExemptInfiltrator && enemyColony) {
      const inEnemyTerritory = enemyColony.direction === 1 ? ant.y >= enemyColony.surfaceY : ant.y <= enemyColony.surfaceY;
      if (inEnemyTerritory) {
        ant.y = enemyColony.direction === 1 ? enemyColony.surfaceY - 1 : enemyColony.surfaceY + 1;
        return;
      }
    }
    let targetColony = colony;
    if (isExemptInfiltrator) {
      if (this.isPointInUndergroundFootprint(ant.x, ant.y, enemyColony)) {
        targetColony = enemyColony;
      } else if (this.isPointInUndergroundFootprint(ant.x, ant.y, colony)) {
        targetColony = colony;
      } else {
        const isEnemySide = enemyColony.direction === 1 ? ant.y >= enemyColony.surfaceY : ant.y <= enemyColony.surfaceY;
        targetColony = isEnemySide ? enemyColony : colony;
      }
    }
    const isUnderground = targetColony.direction === 1 ? ant.y >= targetColony.surfaceY : ant.y <= targetColony.surfaceY;
    if (!isUnderground) return;
    if (this.isPointInUndergroundFootprint(ant.x, ant.y, targetColony)) {
      return;
    }
    const px = ant.x;
    const py = ant.y;
    const CORRIDOR_RADIUS = 12;
    let bestX = px;
    let bestY = py;
    let minCandidateDist = Infinity;
    for (const chamber of targetColony.chambers) {
      const minX = chamber.x - chamber.width / 2;
      const maxX = chamber.x + chamber.width / 2;
      const minY = chamber.y - chamber.height / 2;
      const maxY = chamber.y + chamber.height / 2;
      const cx = Math.max(minX, Math.min(maxX, px));
      const cy = Math.max(minY, Math.min(maxY, py));
      const dist = Math.hypot(px - cx, py - cy);
      if (dist < minCandidateDist) {
        minCandidateDist = dist;
        bestX = cx;
        bestY = cy;
      }
    }
    for (const tunnel of targetColony.tunnels) {
      let waypoints;
      if (tunnel.chamberAId === 0 || tunnel.chamberBId === 0 || tunnel.id === 1) {
        if (!targetColony.nest.tunnelDug) {
          waypoints = this.getExcavatedTunnelWaypoints(targetColony.nest.tunnelDugProgress || 0, targetColony);
        } else {
          waypoints = tunnel.waypoints;
        }
      } else {
        waypoints = tunnel.waypoints;
      }
      for (let i = 0; i < waypoints.length - 1; i++) {
        const p1 = waypoints[i];
        const p2 = waypoints[i + 1];
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const lenSq = dx * dx + dy * dy;
        let projX;
        let projY;
        if (lenSq === 0) {
          projX = p1.x;
          projY = p1.y;
        } else {
          const t = Math.max(0, Math.min(1, ((px - p1.x) * dx + (py - p1.y) * dy) / lenSq));
          projX = p1.x + t * dx;
          projY = p1.y + t * dy;
        }
        const distToSeg = Math.hypot(px - projX, py - projY);
        const distToCorridor = Math.max(0, distToSeg - CORRIDOR_RADIUS);
        if (distToCorridor < minCandidateDist) {
          minCandidateDist = distToCorridor;
          if (distToSeg > 0) {
            bestX = projX + (px - projX) * (CORRIDOR_RADIUS / distToSeg);
            bestY = projY + (py - projY) * (CORRIDOR_RADIUS / distToSeg);
          } else {
            bestX = projX;
            bestY = projY;
          }
        }
      }
    }
    ant.x = bestX;
    ant.y = bestY;
  }
  processDigging(colony) {
    if (colony.nest.tunnelDug) return;
    const maxDiggers = this.config.maxConcurrentDiggers !== void 0 ? this.config.maxConcurrentDiggers : 4;
    const targetX = this.config.width / 2;
    const targetY = colony.surfaceY;
    const storageX = targetX - 200;
    const storageY = colony.surfaceY + colony.direction * 140;
    const midpointX = targetX - 100;
    const midpointY = colony.surfaceY + colony.direction * 70;
    const target = this.config.tunnelDigTarget !== void 0 ? this.config.tunnelDigTarget : 40;
    const p = Math.min(1, Math.max(0, (colony.nest.tunnelDugProgress || 0) / target));
    const digFace = this.getDigFacePosition(p, colony);
    const candidates = colony.ants.filter((a) => !a.carryingFood && !a.carryingEgg);
    const selectedDiggers = candidates.slice(0, maxDiggers);
    const remainingCandidates = candidates.slice(maxDiggers);
    let antsActuallyAtTheFace = 0;
    for (const ant of selectedDiggers) {
      ant.currentAction = "dig_tunnel";
      const distToEntrance = Math.hypot(targetX - ant.x, targetY - ant.y);
      const distToDigFace = Math.hypot(digFace.x - ant.x, digFace.y - ant.y);
      if (distToEntrance <= 12) {
        antsActuallyAtTheFace++;
        ant.x = targetX;
        ant.y = targetY;
        ant.vx = 0;
        ant.vy = 0;
        continue;
      }
      if (distToDigFace <= 12) {
        antsActuallyAtTheFace++;
        ant.x = digFace.x;
        ant.y = digFace.y;
        ant.vx = 0;
        ant.vy = 0;
        continue;
      }
      let destX = digFace.x;
      let destY = digFace.y;
      if (ant.x > storageX + 20) {
        destX = storageX;
        destY = storageY;
      } else {
        const len1 = Math.hypot(midpointX - storageX, midpointY - storageY);
        const totalLen = len1 + Math.hypot(targetX - midpointX, targetY - midpointY);
        const passedMidpointThreshold = colony.direction === 1 ? ant.y > midpointY + 15 : ant.y < midpointY - 15;
        if (p * totalLen > len1 && passedMidpointThreshold) {
          destX = midpointX;
          destY = midpointY;
        }
      }
      const dx = destX - ant.x;
      const dy = destY - ant.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 12) {
        ant.x = destX;
        ant.y = destY;
        ant.vx = 0;
        ant.vy = 0;
      } else {
        ant.vx = dx / dist * this.config.antSpeed;
        ant.vy = dy / dist * this.config.antSpeed;
        ant.x += ant.vx;
        ant.y += ant.vy;
      }
    }
    for (const ant of remainingCandidates) {
      ant.currentAction = "awaiting_dig_slot";
      const distToEntrance = Math.hypot(targetX - ant.x, targetY - ant.y);
      const distToDigFace = Math.hypot(digFace.x - ant.x, digFace.y - ant.y);
      if (distToEntrance <= 12) {
        ant.x = targetX;
        ant.y = targetY;
        ant.vx = 0;
        ant.vy = 0;
        continue;
      }
      if (distToDigFace <= 12) {
        ant.x = digFace.x;
        ant.y = digFace.y;
        ant.vx = 0;
        ant.vy = 0;
        continue;
      }
      let destX = digFace.x;
      let destY = digFace.y;
      if (ant.x > storageX + 20) {
        destX = storageX;
        destY = storageY;
      } else {
        const len1 = Math.hypot(midpointX - storageX, midpointY - storageY);
        const totalLen = len1 + Math.hypot(targetX - midpointX, targetY - midpointY);
        const passedMidpointThreshold = colony.direction === 1 ? ant.y > midpointY + 15 : ant.y < midpointY - 15;
        if (p * totalLen > len1 && passedMidpointThreshold) {
          destX = midpointX;
          destY = midpointY;
        }
      }
      const dx = destX - ant.x;
      const dy = destY - ant.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 12) {
        ant.x = destX;
        ant.y = destY;
        ant.vx = 0;
        ant.vy = 0;
      } else {
        ant.vx = dx / dist * this.config.antSpeed;
        ant.vy = dy / dist * this.config.antSpeed;
        ant.x += ant.vx;
        ant.y += ant.vy;
      }
    }
    const effectiveDiggers = Math.min(antsActuallyAtTheFace, maxDiggers);
    const digRate = this.config.tunnelDigRatePerAnt !== void 0 ? this.config.tunnelDigRatePerAnt : 0.5;
    colony.nest.tunnelDugProgress = (colony.nest.tunnelDugProgress || 0) + digRate * Math.sqrt(effectiveDiggers) * 0.016;
    if (colony.nest.tunnelDugProgress >= target) {
      colony.nest.tunnelDug = true;
    }
  }
};

// from src/combat.ts
var CombatSystem = class {
  constructor(config) {
    this.config = config;
    this.contactRadius = 12;
    this.encounterRadius = config.encounterRadius ?? 40;
    this.baseRequiredRatio = config.baseRequiredRatio ?? 1.2;
    this.baseCombatDamage = config.baseCombatDamage ?? 0.05;
  }
  assessEncounter(ant, ownColony, enemyColony) {
    if (ant.health <= 0) {
      ant.combatAction = void 0;
      ant.combatAllyCount = void 0;
      ant.combatEnemyCount = void 0;
      return;
    }
    const isInSharedLane = ant.y >= 200 && ant.y <= 600;
    const isAntInfiltrator = ant.currentAction === "infiltrate" || ant.currentAction === "smuggle_home";
    const enemiesInRange = [];
    for (const enemy of enemyColony.ants) {
      if (enemy.health <= 0) continue;
      const dist = Math.hypot(enemy.x - ant.x, enemy.y - ant.y);
      if (dist <= this.encounterRadius) {
        const isEnemyInfiltrator = enemy.currentAction === "infiltrate" || enemy.currentAction === "smuggle_home";
        if (isInSharedLane || isAntInfiltrator || isEnemyInfiltrator) {
          enemiesInRange.push(enemy);
        }
      }
    }
    if (enemiesInRange.length === 0) {
      ant.combatAction = void 0;
      ant.combatAllyCount = void 0;
      ant.combatEnemyCount = void 0;
      return;
    }
    let allyCount = 0;
    for (const ally of ownColony.ants) {
      if (ally.health <= 0 || ally.id === ant.id) continue;
      const dist = Math.hypot(ally.x - ant.x, ally.y - ant.y);
      if (dist <= this.encounterRadius) {
        allyCount++;
      }
    }
    const totalAllies = allyCount + 1;
    const totalEnemies = enemiesInRange.length;
    ant.combatAllyCount = totalAllies;
    ant.combatEnemyCount = totalEnemies;
    const localRatio = totalAllies / totalEnemies;
    const maxAge = this.config.workerMaxAge ?? 2e4;
    const ageFraction = Math.min(1, Math.max(0, (ant.age || 0) / maxAge));
    const requiredRatio = this.baseRequiredRatio * (1 - 0.5 * ageFraction);
    const isInOwnTerritory = (ant.colonyId ?? ownColony.id) === 0 ? ant.y >= 600 : ant.y <= 200;
    const isDefenderAgainstIntruder = isInOwnTerritory && !isAntInfiltrator && enemiesInRange.some((e) => e.currentAction === "infiltrate" || e.currentAction === "smuggle_home");
    if (isDefenderAgainstIntruder) {
      ant.combatAction = "engage";
    } else if (localRatio >= requiredRatio) {
      ant.combatAction = "engage";
    } else {
      ant.combatAction = "flee";
      let nearestEnemy = enemiesInRange[0];
      let minDist = Math.hypot(nearestEnemy.x - ant.x, nearestEnemy.y - ant.y);
      for (let i = 1; i < enemiesInRange.length; i++) {
        const d = Math.hypot(enemiesInRange[i].x - ant.x, enemiesInRange[i].y - ant.y);
        if (d < minDist) {
          minDist = d;
          nearestEnemy = enemiesInRange[i];
        }
      }
      const dx = nearestEnemy.x - ant.x;
      const dy = nearestEnemy.y - ant.y;
      const dist = Math.hypot(dx, dy);
      let repX = 0;
      let repY = 0;
      if (dist >= 1e-3) {
        repX = -dx / dist;
        repY = -dy / dist;
      } else {
        const speed = Math.hypot(ant.vx, ant.vy);
        if (speed > 1e-4) {
          const sideSign = ant.id % 2 === 0 ? 1 : -1;
          repX = -ant.vy / speed * sideSign;
          repY = ant.vx / speed * sideSign;
        }
      }
      const repStrength = 0.7;
      const targetSpeed = this.config.antSpeed;
      ant.vx = ant.vx + repX * repStrength * targetSpeed;
      ant.vy = ant.vy + repY * repStrength * targetSpeed;
      const newSpeed = Math.hypot(ant.vx, ant.vy);
      if (newSpeed > 1e-4) {
        ant.vx = ant.vx / newSpeed * targetSpeed;
        ant.vy = ant.vy / newSpeed * targetSpeed;
      }
    }
  }
  resolveCombat(colonyA, colonyB, colonyLifecycle) {
    const contactsA = [];
    const contactsB = [];
    for (const antA of colonyA.ants) {
      if (antA.health <= 0 || antA.combatAction !== "engage") continue;
      let inContact = false;
      for (const antB of colonyB.ants) {
        if (antB.health <= 0 || antB.combatAction !== "engage") continue;
        const dist = Math.hypot(antA.x - antB.x, antA.y - antB.y);
        if (dist <= this.contactRadius) {
          inContact = true;
          break;
        }
      }
      if (inContact) {
        const allies = antA.combatAllyCount ?? 1;
        const enemies = antA.combatEnemyCount ?? 1;
        const damage = this.baseCombatDamage * enemies ** 2 / Math.max(1, allies ** 2);
        contactsA.push({ ant: antA, damage });
      }
    }
    for (const antB of colonyB.ants) {
      if (antB.health <= 0 || antB.combatAction !== "engage") continue;
      let inContact = false;
      for (const antA of colonyA.ants) {
        if (antA.health <= 0 || antA.combatAction !== "engage") continue;
        const dist = Math.hypot(antB.x - antA.x, antB.y - antA.y);
        if (dist <= this.contactRadius) {
          inContact = true;
          break;
        }
      }
      if (inContact) {
        const allies = antB.combatAllyCount ?? 1;
        const enemies = antB.combatEnemyCount ?? 1;
        const damage = this.baseCombatDamage * enemies ** 2 / Math.max(1, allies ** 2);
        contactsB.push({ ant: antB, damage });
      }
    }
    for (const item of contactsA) {
      item.ant.lastDamageSource = "combat";
      if (colonyLifecycle) {
        colonyLifecycle.damageAnt(item.ant, item.damage);
      } else {
        item.ant.health = Math.max(0, item.ant.health - item.damage);
      }
    }
    for (const item of contactsB) {
      item.ant.lastDamageSource = "combat";
      if (colonyLifecycle) {
        colonyLifecycle.damageAnt(item.ant, item.damage);
      } else {
        item.ant.health = Math.max(0, item.ant.health - item.damage);
      }
    }
  }
};

// from src/simulation.ts
var DEFAULT_CONFIG = {
  width: 900,
  height: 800,
  groundLevelY: 400,
  directSensingRange: 75,
  nestReachRadius: 20,
  foodReachRadius: 15,
  antSpeed: 2.2,
  initialPopulation: 15,
  foodCostPerAntSpawn: 2,
  explorationChance: 0.12,
  eggIncubationSeconds: 12,
  eggLayChance: 0.6,
  tunnelDigTarget: 40,
  tunnelDigRatePerAnt: 0.5,
  maxConcurrentDiggers: 4,
  workerMaxAge: 2e4,
  theftChance: 0.02,
  theftAmount: 5,
  pheromone: {
    width: 900,
    height: 800,
    cellSize: 10,
    emitStrength: 0.05,
    decayRate: 0.015,
    // 1.5% decay per tick
    followThreshold: 0.08,
    maxCellStrength: 1
  }
};
var HUNGER_DECAY_PER_TICK = 25e-5;
var ZERO_ENERGY_DAMAGE_TICKS = 50;
var ZERO_ENERGY_DAMAGE_PER_TICK = 0.02;
var Simulation = class {
  constructor(customConfig) {
    this.colonies = [];
    this.foodNodes = [];
    this.tickCount = 0;
    this.taskCommittedWanderViolations = 0;
    this.nextAntId = 1;
    this.nextEggId = 1;
    this.nextFoodItemId = 1;
    this.config = {
      ...DEFAULT_CONFIG,
      ...customConfig,
      pheromone: {
        ...DEFAULT_CONFIG.pheromone,
        ...customConfig?.pheromone || {}
      }
    };
    this.tunnelNetwork = new TunnelNetwork(this.config);
    this.colonyLifecycle = new ColonyLifecycle(this.config);
    this.combatSystem = new CombatSystem(this.config);
    const cx = this.config.width / 2;
    const surfaceY0 = Math.round(this.config.height * 0.75);
    const surfaceY1 = Math.round(this.config.height * 0.25);
    this.colonies = [
      {
        id: 0,
        surfaceY: surfaceY0,
        direction: 1,
        nest: {
          x: cx,
          y: surfaceY0 - 20,
          radius: 24,
          foodStore: 10,
          population: this.config.initialPopulation,
          spawnProgress: 0,
          tunnelDug: false,
          tunnelDugProgress: 0
        },
        queen: {
          x: cx + 200,
          y: surfaceY0 + 140,
          radius: 18,
          queenHealth: 1,
          isDead: false,
          zeroHealthElapsedSeconds: 0
        },
        chambers: [],
        tunnels: [],
        ants: [],
        eggs: [],
        foodItems: [],
        pheromones: new PheromoneGrid(this.config.pheromone)
      },
      {
        id: 1,
        surfaceY: surfaceY1,
        direction: -1,
        nest: {
          x: cx,
          y: surfaceY1 + 20,
          radius: 24,
          foodStore: 10,
          population: this.config.initialPopulation,
          spawnProgress: 0,
          tunnelDug: false,
          tunnelDugProgress: 0
        },
        queen: {
          x: cx + 200,
          y: surfaceY1 - 140,
          radius: 18,
          queenHealth: 1,
          isDead: false,
          zeroHealthElapsedSeconds: 0
        },
        chambers: [],
        tunnels: [],
        ants: [],
        eggs: [],
        foodItems: [],
        pheromones: new PheromoneGrid(this.config.pheromone)
      }
    ];
    this.initChambersAndTunnels();
    this.initDefaultFoodNodes();
    this.spawnInitialAnts();
  }
  get pheromones() {
    return this.colonies[0].pheromones;
  }
  set pheromones(v) {
    this.colonies[0].pheromones = v;
  }
  get nest() {
    return this.colonies[0].nest;
  }
  set nest(v) {
    this.colonies[0].nest = v;
  }
  get queen() {
    return this.colonies[0].queen;
  }
  set queen(v) {
    this.colonies[0].queen = v;
  }
  get chambers() {
    return this.colonies[0].chambers;
  }
  set chambers(v) {
    this.colonies[0].chambers = v;
  }
  get tunnels() {
    return this.colonies[0].tunnels;
  }
  set tunnels(v) {
    this.colonies[0].tunnels = v;
  }
  get ants() {
    return this.colonies[0].ants;
  }
  set ants(v) {
    this.colonies[0].ants = v;
  }
  get eggs() {
    return this.colonies[0].eggs;
  }
  set eggs(v) {
    this.colonies[0].eggs = v;
  }
  resolveColony(c) {
    if (typeof c === "number") {
      return this.colonies[c] || this.colonies[0];
    }
    return c || this.colonies[0];
  }
  initChambersAndTunnels() {
    for (const colony of this.colonies) {
      this.tunnelNetwork.initChambersAndTunnels(colony);
    }
  }
  selectFoodReturnChamber(queenHealth, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    return this.tunnelNetwork.selectFoodReturnChamber(queenHealth, colony);
  }
  getDigFacePosition(progressFraction, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    return this.tunnelNetwork.getDigFacePosition(progressFraction, colony);
  }
  getExcavatedTunnelWaypoints(progressFraction, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    return this.tunnelNetwork.getExcavatedTunnelWaypoints(progressFraction, colony);
  }
  getTunnelWaypoints(fromChamberId, toChamberId, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    return this.tunnelNetwork.getTunnelWaypoints(fromChamberId, toChamberId, colony);
  }
  initDefaultFoodNodes() {
    const cx = this.config.width / 2;
    this.foodNodes = [
      {
        id: 1,
        x: cx - 220,
        y: 300,
        quantity: 120,
        maxQuantity: 150,
        respawnRate: 0.02
      },
      {
        id: 2,
        x: cx + 240,
        y: 360,
        quantity: 120,
        maxQuantity: 150,
        respawnRate: 0.02
      },
      {
        id: 3,
        x: cx + 180,
        y: 260,
        quantity: 80,
        maxQuantity: 100,
        respawnRate: 0.01
      }
    ];
  }
  spawnInitialAnts() {
    this.colonyLifecycle.spawnInitialAnts(this.colonies, () => this.nextAntId++, this.tunnelNetwork);
  }
  setAntWaypointPath(ant, fromChamberId, toChamberId, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    this.tunnelNetwork.setAntWaypointPath(ant, fromChamberId, toChamberId, colony);
  }
  spawnAnt(colonyInput) {
    const colony = this.resolveColony(colonyInput);
    return this.colonyLifecycle.spawnAnt(colony, () => this.nextAntId++, this.tunnelNetwork);
  }
  damageAnt(ant, amount) {
    this.colonyLifecycle.damageAnt(ant, amount);
  }
  processDeadAnts() {
    this.colonyLifecycle.processDeadAnts(this.colonies);
  }
  processFoodNodes() {
    for (let i = this.foodNodes.length - 1; i >= 0; i--) {
      const food = this.foodNodes[i];
      if (food.quantity <= 0) {
        this.foodNodes.splice(i, 1);
        const margin = 80;
        const newX = margin + __antRandom() * (this.config.width - margin * 2);
        const newY = 240 + __antRandom() * 320;
        this.foodNodes.push({
          id: this.nextAntId++,
          x: newX,
          y: newY,
          quantity: 120,
          maxQuantity: 150,
          respawnRate: 0.02
        });
      } else if (food.quantity < food.maxQuantity) {
        food.quantity = Math.min(food.maxQuantity, food.quantity + food.respawnRate);
      }
    }
  }
  tick() {
    this.tickCount++;
    this.processDeadAnts();
    for (const colony of this.colonies) {
      colony.pheromones.decay();
      this.colonyLifecycle.processQueenMortality(colony, () => this.nextEggId++);
    }
    this.processFoodNodes();
    for (const colony of this.colonies) {
      this.colonyLifecycle.processEggLifecycle(colony, () => this.nextAntId++, this.tunnelNetwork);
      this.tunnelNetwork.processDigging(colony);
    }
    for (let i = 0; i < this.colonies.length; i++) {
      const ownColony = this.colonies[i];
      const enemyColony = this.colonies[(i + 1) % this.colonies.length];
      for (const ant of ownColony.ants) {
        this.combatSystem.assessEncounter(ant, ownColony, enemyColony);
      }
    }
    if (this.colonies.length >= 2) {
      this.combatSystem.resolveCombat(this.colonies[0], this.colonies[1], this.colonyLifecycle);
    }
    for (const colony of this.colonies) {
      for (const ant of colony.ants) {
        this.updateAnt(ant, colony);
      }
    }
    this.processDeadAnts();
  }
  isPointInUndergroundFootprint(px, py, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    return this.tunnelNetwork.isPointInUndergroundFootprint(px, py, colony);
  }
  enforceUndergroundBoundary(ant, colonyInput, enemyColonyInput) {
    const colony = this.resolveColony(colonyInput);
    const enemyColony = enemyColonyInput !== void 0 ? this.resolveColony(enemyColonyInput) : this.colonies.find((c) => c.id !== colony.id);
    this.tunnelNetwork.enforceUndergroundBoundary(ant, colony, enemyColony);
  }
  updateAnt(ant, colonyInput) {
    const colony = this.resolveColony(colonyInput);
    const enemyColony = this.colonies.find((c) => c.id !== colony.id);
    this.colonyLifecycle.processAgingAndHunger(ant, colony);
    if (ant.health <= 0) {
      return;
    }
    if (!colony.nest.tunnelDug && !ant.carryingEgg && ant.currentAction !== "infiltrate" && ant.currentAction !== "smuggle_home") {
      this.enforceUndergroundBoundary(ant, colony, enemyColony);
      if (colony.direction === 1) {
        ant.y = Math.max(200, ant.y);
      } else {
        ant.y = Math.min(600, ant.y);
      }
      return;
    }
    if (ant.currentAction === "infiltrate") {
      if (!enemyColony) {
        ant.currentAction = "idle";
        return;
      }
      if (!ant.waypointPath || ant.waypointPath.length === 0) {
        const targetX = enemyColony.nest.x;
        const targetY = enemyColony.surfaceY;
        const dx = targetX - ant.x;
        const dy = targetY - ant.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 12) {
          this.setAntWaypointPath(ant, 0, 1, enemyColony);
          ant.targetChamberId = 1;
        } else {
          ant.vx = dx / dist * this.config.antSpeed;
          ant.vy = dy / dist * this.config.antSpeed;
          ant.x += ant.vx;
          ant.y += ant.vy;
        }
      } else {
        const currentTarget = ant.waypointPath[ant.waypointIndex || 0];
        if (!currentTarget) {
          ant.waypointPath = void 0;
          return;
        }
        const dx = currentTarget.x - ant.x;
        const dy = currentTarget.y - ant.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 12) {
          if (ant.waypointIndex < ant.waypointPath.length - 1) {
            ant.waypointIndex += 1;
          } else {
            const theftAmt = this.config.theftAmount !== void 0 ? this.config.theftAmount : 5;
            const available = enemyColony.nest.foodStore;
            const stolen = Math.min(theftAmt, available);
            if (stolen > 0) {
              enemyColony.nest.foodStore = Math.max(0, enemyColony.nest.foodStore - stolen);
              ant.carryingFood = true;
              const foodItem = {
                id: this.nextFoodItemId++,
                x: ant.x,
                y: ant.y,
                amount: stolen,
                carrierAntId: ant.id,
                ownerColonyId: colony.id
              };
              colony.foodItems.push(foodItem);
            }
            ant.currentAction = "smuggle_home";
            this.setAntWaypointPath(ant, 1, 0, enemyColony);
          }
        } else {
          ant.vx = dx / dist * this.config.antSpeed;
          ant.vy = dy / dist * this.config.antSpeed;
          ant.x += ant.vx;
          ant.y += ant.vy;
        }
      }
      this.enforceUndergroundBoundary(ant, colony, enemyColony);
      const boundaryColony = enemyColony;
      if (boundaryColony.direction === 1) {
        ant.y = Math.max(200, ant.y);
      } else {
        ant.y = Math.min(600, ant.y);
      }
      return;
    }
    if (ant.currentAction === "smuggle_home") {
      if (!enemyColony) {
        ant.currentAction = "return_to_nest";
        return;
      }
      if (ant.waypointPath && ant.waypointPath.length > 0) {
        const currentTarget = ant.waypointPath[ant.waypointIndex || 0];
        if (!currentTarget) {
          ant.waypointPath = void 0;
        } else {
          const dx = currentTarget.x - ant.x;
          const dy = currentTarget.y - ant.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= 12) {
            if (ant.waypointIndex < ant.waypointPath.length - 1) {
              ant.waypointIndex += 1;
            } else {
              ant.waypointPath = void 0;
              ant.waypointIndex = 0;
              ant.targetChamberId = 1;
              this.setAntWaypointPath(ant, 0, ant.targetChamberId, colony);
              ant.currentAction = "return_to_nest";
            }
          } else {
            ant.vx = dx / dist * this.config.antSpeed;
            ant.vy = dy / dist * this.config.antSpeed;
            ant.x += ant.vx;
            ant.y += ant.vy;
          }
        }
      } else {
        const dx = colony.nest.x - ant.x;
        const dy = colony.surfaceY - ant.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 12) {
          ant.targetChamberId = this.selectFoodReturnChamber(colony.queen.queenHealth, colony);
          this.setAntWaypointPath(ant, 0, ant.targetChamberId, colony);
        } else {
          ant.vx = dx / dist * this.config.antSpeed;
          ant.vy = dy / dist * this.config.antSpeed;
          ant.x += ant.vx;
          ant.y += ant.vy;
        }
      }
      this.enforceUndergroundBoundary(ant, colony, enemyColony);
      if (ant.carryingFood) {
        const food = colony.foodItems.find((f) => f.carrierAntId === ant.id);
        if (food) {
          food.x = ant.x;
          food.y = ant.y;
        }
      }
      return;
    }
    if (ant.carryingEgg) {
      ant.currentAction = "transport_egg";
      if (!ant.waypointPath || ant.waypointPath.length === 0) {
        this.setAntWaypointPath(ant, 3, 2, colony);
      }
      const egg = colony.eggs.find((e) => e.carrierAntId === ant.id || e.state === "carried" && e.carrierAntId === ant.id);
      if (egg) {
        egg.x = ant.x;
        egg.y = ant.y;
      }
      const currentTarget = ant.waypointPath ? ant.waypointPath[ant.waypointIndex || 0] : void 0;
      if (!currentTarget) {
        ant.carryingEgg = false;
        return;
      }
      const dx = currentTarget.x - ant.x;
      const dy = currentTarget.y - ant.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 12) {
        if (ant.waypointIndex < (ant.waypointPath ? ant.waypointPath.length - 1 : 0)) {
          ant.waypointIndex += 1;
        } else {
          ant.carryingEgg = false;
          if (egg) {
            egg.state = "nursery";
            egg.carrierAntId = void 0;
            const nursery = colony.chambers.find((c) => c.chamberType === "nursery");
            egg.x = (nursery ? nursery.x : ant.x) + (__antRandom() - 0.5) * 16;
            egg.y = (nursery ? nursery.y : ant.y) + (__antRandom() - 0.5) * 16;
          }
          this.setAntWaypointPath(ant, 2, 0, colony);
        }
      } else {
        ant.vx = dx / dist * this.config.antSpeed;
        ant.vy = dy / dist * this.config.antSpeed;
      }
      ant.x += ant.vx;
      ant.y += ant.vy;
      return;
    }
    if (ant.carryingFood) {
      if (ant.currentAction !== "smuggle_home") {
        ant.currentAction = "return_to_nest";
      }
      const ownColony = this.colonies.find((c) => c.id === ant.colonyId) ?? colony;
      if (!ant.targetChamberId) {
        ant.targetChamberId = this.selectFoodReturnChamber(ownColony.queen.queenHealth, ownColony);
      }
      if (!ant.waypointPath || ant.waypointPath.length === 0) {
        this.setAntWaypointPath(ant, 0, ant.targetChamberId, ownColony);
      }
      const currentTarget = ant.waypointPath ? ant.waypointPath[ant.waypointIndex || 0] : void 0;
      if (!currentTarget) {
        return;
      }
      const dx = currentTarget.x - ant.x;
      const dy = currentTarget.y - ant.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 12) {
        if (ant.waypointIndex < (ant.waypointPath ? ant.waypointPath.length - 1 : 0)) {
          ant.waypointIndex += 1;
        } else {
          if (ant.targetChamberId === 0) {
            this.setAntWaypointPath(ant, 0, 1, ownColony);
            ant.targetChamberId = 1;
          } else if (ant.targetChamberId === 3) {
            if (!ownColony.queen.isDead) {
              if (ownColony.queen.queenHealth >= 0.95 && ownColony.eggs.some((e) => e.state === "queen_chamber")) {
                this.setAntWaypointPath(ant, 3, 1, ownColony);
                ant.targetChamberId = 1;
              } else {
                ownColony.queen.queenHealth = Math.min(1, ownColony.queen.queenHealth + 0.25);
                ant.carryingFood = false;
                this.consumeFoodItem(ant, ownColony);
                const layChance = this.config.eggLayChance !== void 0 ? this.config.eggLayChance : 0.6;
                let eggToCarry = ownColony.eggs.find((e) => e.state === "queen_chamber");
                if (__antRandom() < layChance) {
                  eggToCarry = {
                    id: this.nextEggId++,
                    x: ownColony.queen.x + (__antRandom() - 0.5) * 8,
                    y: ownColony.queen.y + (__antRandom() - 0.5) * 8,
                    incubationSeconds: 0,
                    state: "queen_chamber",
                    careLevel: 1
                  };
                  ownColony.eggs.push(eggToCarry);
                }
                if (eggToCarry && eggToCarry.state === "queen_chamber") {
                  ant.carryingEgg = true;
                  eggToCarry.state = "carried";
                  eggToCarry.carrierAntId = ant.id;
                  this.setAntWaypointPath(ant, 3, 2, ownColony);
                  ant.targetChamberId = void 0;
                  ant.currentAction = "transport_egg";
                } else {
                  this.setAntWaypointPath(ant, 3, 0, ownColony);
                  ant.targetChamberId = void 0;
                }
              }
            } else {
              ant.carryingFood = false;
              this.consumeFoodItem(ant, ownColony);
              this.setAntWaypointPath(ant, 3, 0, ownColony);
              ant.targetChamberId = void 0;
            }
          } else if (ant.targetChamberId === 2) {
            const nurseryEggs = ownColony.eggs.filter((e) => e.state === "nursery");
            if (nurseryEggs.length > 0) {
              const royalCandidate = nurseryEggs.find((e) => e.isRoyalCandidate);
              if (royalCandidate) {
                royalCandidate.careLevel = Math.min(1, (royalCandidate.careLevel ?? 1) + 0.7);
              } else {
                nurseryEggs.sort((a, b) => (a.careLevel ?? 1) - (b.careLevel ?? 1));
                nurseryEggs[0].careLevel = Math.min(1, (nurseryEggs[0].careLevel ?? 1) + 0.35);
              }
            }
            ant.carryingFood = false;
            this.consumeFoodItem(ant, ownColony);
            this.setAntWaypointPath(ant, 2, 0, ownColony);
            ant.targetChamberId = void 0;
          } else {
            const carriedFood = ownColony.foodItems.find((f) => f.carrierAntId === ant.id) || colony.foodItems.find((f) => f.carrierAntId === ant.id);
            const amountToDeposit = carriedFood ? carriedFood.amount : 1;
            ownColony.nest.foodStore += amountToDeposit;
            ant.carryingFood = false;
            this.consumeFoodItem(ant, ownColony);
            this.setAntWaypointPath(ant, 1, 0, ownColony);
            ant.targetChamberId = void 0;
          }
        }
      } else {
        ant.vx = dx / dist * this.config.antSpeed;
        ant.vy = dy / dist * this.config.antSpeed;
      }
      colony.pheromones.deposit(ant.x, ant.y, this.config.pheromone.emitStrength);
    } else if (ant.waypointPath && ant.waypointPath.length > 0) {
      const currentTarget = ant.waypointPath[ant.waypointIndex || 0];
      const dx = currentTarget.x - ant.x;
      const dy = currentTarget.y - ant.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 12) {
        if (ant.waypointIndex < ant.waypointPath.length - 1) {
          ant.waypointIndex += 1;
        } else {
          if (ant.targetChamberId === 3 && !ant.carryingFood && !ant.carryingEgg) {
            const pendingEgg = colony.eggs.find((e) => e.state === "queen_chamber");
            if (pendingEgg) {
              ant.carryingEgg = true;
              pendingEgg.state = "carried";
              pendingEgg.carrierAntId = ant.id;
              this.setAntWaypointPath(ant, 3, 2, colony);
              ant.targetChamberId = void 0;
              ant.currentAction = "transport_egg";
              return;
            }
          }
          ant.waypointPath = void 0;
          ant.waypointIndex = 0;
          ant.targetChamberId = void 0;
        }
      } else {
        ant.vx = dx / dist * this.config.antSpeed;
        ant.vy = dy / dist * this.config.antSpeed;
      }
    } else {
      const distToQueen = Math.hypot(ant.x - colony.queen.x, ant.y - colony.queen.y);
      if (!ant.carryingFood && !ant.carryingEgg && distToQueen <= 35) {
        const pendingEgg = colony.eggs.find((e) => e.state === "queen_chamber");
        if (pendingEgg) {
          ant.carryingEgg = true;
          pendingEgg.state = "carried";
          pendingEgg.carrierAntId = ant.id;
          this.setAntWaypointPath(ant, 3, 2, colony);
          ant.currentAction = "transport_egg";
          return;
        }
      }
      if (!ant.carryingFood && !ant.carryingEgg && !ant.waypointPath && colony.eggs.some((e) => e.state === "queen_chamber")) {
        if (__antRandom() < 0.15) {
          ant.targetChamberId = 3;
          this.setAntWaypointPath(ant, 0, 3, colony);
          return;
        }
      }
      let sensedFood = null;
      let minDistance = Infinity;
      for (const food of this.foodNodes) {
        if (food.quantity <= 0) continue;
        const dist = Math.hypot(food.x - ant.x, food.y - ant.y);
        if (dist <= this.config.directSensingRange && dist < minDistance) {
          minDistance = dist;
          sensedFood = food;
        }
      }
      if (sensedFood) {
        ant.wanderTicksRemaining = 0;
        ant.currentAction = "forage_direct";
        const dx = sensedFood.x - ant.x;
        const dy = sensedFood.y - ant.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= this.config.foodReachRadius) {
          sensedFood.quantity = Math.max(0, sensedFood.quantity - 1);
          ant.carryingFood = true;
          const foodItem = {
            id: this.nextFoodItemId++,
            x: ant.x,
            y: ant.y,
            amount: 1,
            carrierAntId: ant.id,
            ownerColonyId: colony.id
          };
          colony.foodItems.push(foodItem);
          ant.targetChamberId = this.selectFoodReturnChamber(colony.queen.queenHealth, colony);
          this.setAntWaypointPath(ant, 0, ant.targetChamberId, colony);
        } else {
          ant.vx = dx / dist * this.config.antSpeed;
          ant.vy = dy / dist * this.config.antSpeed;
        }
      } else {
        const trail = colony.pheromones.findStrongestNeighbor(
          ant.x,
          ant.y,
          ant.vx,
          ant.vy
        );
        if (trail && trail.strength >= this.config.pheromone.followThreshold) {
          ant.wanderTicksRemaining = 0;
          if (__antRandom() < this.config.explorationChance) {
            ant.currentAction = "idle";
            const angleNoise = (__antRandom() - 0.5) * 0.4;
            const currentAngle = Math.atan2(ant.vy, ant.vx);
            const newAngle = currentAngle + angleNoise;
            ant.vx = Math.cos(newAngle) * this.config.antSpeed;
            ant.vy = Math.sin(newAngle) * this.config.antSpeed;
          } else {
            ant.currentAction = "follow_trail";
            const dx = trail.targetX - ant.x;
            const dy = trail.targetY - ant.y;
            const dist = Math.hypot(dx, dy) || 1;
            const targetVx = dx / dist * this.config.antSpeed;
            const targetVy = dy / dist * this.config.antSpeed;
            ant.vx = ant.vx * 0.4 + targetVx * 0.6;
            ant.vy = ant.vy * 0.4 + targetVy * 0.6;
            const speed = Math.hypot(ant.vx, ant.vy) || 1;
            ant.vx = ant.vx / speed * this.config.antSpeed;
            ant.vy = ant.vy / speed * this.config.antSpeed;
          }
        } else {
          const isAtHomeEntrance = Math.hypot(ant.x - colony.nest.x, ant.y - colony.surfaceY) <= 30;
          if (isAtHomeEntrance && !ant.carryingFood && !ant.carryingEgg && !ant.waypointPath && enemyColony && enemyColony.nest.tunnelDug && enemyColony.nest.foodStore > 0) {
            const theftChance = this.config.theftChance !== void 0 ? this.config.theftChance : 0.02;
            if (__antRandom() < theftChance) {
              ant.currentAction = "infiltrate";
              ant.targetX = enemyColony.nest.x;
              ant.targetY = enemyColony.surfaceY;
              ant.waypointPath = void 0;
              ant.waypointIndex = 0;
              ant.wanderTicksRemaining = 0;
              return;
            }
          }
          ant.currentAction = "idle";
          if (!ant.wanderTicksRemaining || ant.wanderTicksRemaining <= 0) {
            const isTaskCommitted = ["infiltrate", "smuggle_home", "transport_egg"].includes(ant.currentAction) || ant.targetChamberId !== void 0;
            if (isTaskCommitted) {
              this.taskCommittedWanderViolations++;
            }
            ant.wanderTicksRemaining = 45;
            const angleNoise = (__antRandom() - 0.5) * 0.4;
            const currentAngle = Math.atan2(ant.vy, ant.vx);
            const newAngle = currentAngle + angleNoise;
            ant.vx = Math.cos(newAngle) * this.config.antSpeed;
            ant.vy = Math.sin(newAngle) * this.config.antSpeed;
          } else {
            ant.wanderTicksRemaining -= 1;
            const currentAngle = Math.atan2(ant.vy, ant.vx);
            const angleNoise = (__antRandom() - 0.5) * 0.05;
            const newAngle = currentAngle + angleNoise;
            ant.vx = Math.cos(newAngle) * this.config.antSpeed;
            ant.vy = Math.sin(newAngle) * this.config.antSpeed;
          }
        }
      }
      if (!sensedFood && !ant.carryingFood && !ant.carryingEgg) {
        const otherColony = this.colonies.find((c) => c.id !== colony.id);
        if (otherColony) {
          const foreignNeighbor = otherColony.pheromones.findStrongestNeighbor(ant.x, ant.y, 0, 0);
          const foreignSelf = otherColony.pheromones.getStrength(ant.x, ant.y);
          const threshold = this.config.pheromone.followThreshold;
          if (foreignSelf >= threshold || foreignNeighbor && foreignNeighbor.strength >= threshold) {
            let targetX = foreignNeighbor ? foreignNeighbor.targetX : ant.x;
            let targetY = foreignNeighbor ? foreignNeighbor.targetY : ant.y;
            if (!foreignNeighbor) {
              const coords = otherColony.pheromones.getCellCoords(ant.x, ant.y);
              targetX = (coords.col + 0.5) * otherColony.pheromones.cellSize;
              targetY = (coords.row + 0.5) * otherColony.pheromones.cellSize;
            }
            let fdx = targetX - ant.x;
            let fdy = targetY - ant.y;
            let fdist = Math.hypot(fdx, fdy);
            let repX = 0;
            let repY = 0;
            if (fdist >= 1e-3) {
              repX = -fdx / fdist;
              repY = -fdy / fdist;
            } else {
              const currentSpeed = Math.hypot(ant.vx, ant.vy);
              if (currentSpeed > 1e-4) {
                const sideSign = ant.id % 2 === 0 ? 1 : -1;
                repX = -ant.vy / currentSpeed * sideSign;
                repY = ant.vx / currentSpeed * sideSign;
              }
            }
            const repStrength = 0.7;
            ant.vx = ant.vx + repX * repStrength * this.config.antSpeed;
            ant.vy = ant.vy + repY * repStrength * this.config.antSpeed;
            const speed = Math.hypot(ant.vx, ant.vy);
            if (speed > 1e-4) {
              ant.vx = ant.vx / speed * this.config.antSpeed;
              ant.vy = ant.vy / speed * this.config.antSpeed;
            }
          }
        }
      }
    }
    ant.x += ant.vx;
    ant.y += ant.vy;
    this.enforceUndergroundBoundary(ant, colony);
    if (colony.direction === 1) {
      ant.y = Math.max(200, ant.y);
    } else {
      ant.y = Math.min(600, ant.y);
    }
    const margin = 10;
    if (ant.x < margin) {
      ant.x = margin;
      ant.vx = Math.abs(ant.vx);
    } else if (ant.x > this.config.width - margin) {
      ant.x = this.config.width - margin;
      ant.vx = -Math.abs(ant.vx);
    }
    if (!ant.waypointPath) {
      if (colony.direction === 1) {
        if (ant.y < margin) {
          ant.y = margin;
          ant.vy = Math.abs(ant.vy);
        } else if (ant.y > colony.surfaceY - 5) {
          ant.y = colony.surfaceY - 5;
          ant.vy = -Math.abs(ant.vy);
        }
      } else {
        if (ant.y < colony.surfaceY + 5) {
          ant.y = colony.surfaceY + 5;
          ant.vy = Math.abs(ant.vy);
        } else if (ant.y > this.config.height - margin) {
          ant.y = this.config.height - margin;
          ant.vy = -Math.abs(ant.vy);
        }
      }
    } else {
      if (colony.direction === 1) {
        if (ant.y > this.config.height - margin) {
          ant.y = this.config.height - margin;
          ant.vy = -Math.abs(ant.vy);
        }
      } else {
        if (ant.y < margin) {
          ant.y = margin;
          ant.vy = Math.abs(ant.vy);
        }
      }
    }
    if (ant.carryingFood) {
      const food = colony.foodItems.find((f) => f.carrierAntId === ant.id);
      if (food) {
        food.x = ant.x;
        food.y = ant.y;
      }
    }
  }
  consumeFoodItem(ant, colony) {
    const idx = colony.foodItems.findIndex((f) => f.carrierAntId === ant.id);
    if (idx !== -1) {
      colony.foodItems.splice(idx, 1);
    }
  }
};

// from src/colony_lifecycle.ts
var ColonyLifecycle = class {
  constructor(config) {
    this.config = config;
  }
  spawnAnt(colony, getNextAntId, tunnelNetwork) {
    const nursery = colony.chambers.find((c) => c.chamberType === "nursery");
    const startX = nursery ? nursery.x : colony.nest.x;
    const startY = nursery ? nursery.y : colony.nest.y;
    const angle = __antRandom() * Math.PI * 2;
    const speed = this.config.antSpeed;
    const ant = {
      id: getNextAntId(),
      x: startX + (__antRandom() - 0.5) * 8,
      y: startY + (__antRandom() - 0.5) * 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      energy: 1,
      health: 1,
      age: 0,
      carryingFood: false,
      currentAction: "idle"
    };
    if (nursery) {
      tunnelNetwork.setAntWaypointPath(ant, 2, 0, colony);
    }
    colony.ants.push(ant);
    return ant;
  }
  spawnInitialAnts(colonies, getNextAntId, tunnelNetwork) {
    for (const colony of colonies) {
      for (let i = 0; i < this.config.initialPopulation; i++) {
        this.spawnAnt(colony, getNextAntId, tunnelNetwork);
      }
    }
  }
  damageAnt(ant, amount) {
    ant.health = Math.max(0, ant.health - amount);
  }
  processDeadAnts(colonies) {
    for (const colony of colonies) {
      for (let i = colony.ants.length - 1; i >= 0; i--) {
        const ant = colony.ants[i];
        if (ant.health <= 0) {
          if (ant.carryingFood) {
            const foodIdx = colony.foodItems.findIndex((f) => f.carrierAntId === ant.id);
            if (foodIdx !== -1) {
              colony.foodItems.splice(foodIdx, 1);
            }
          }
          if (ant.carryingEgg) {
            const egg = colony.eggs.find((e) => e.carrierAntId === ant.id);
            if (egg) {
              if (ant.lastDamageSource === "combat") {
                const eggIndex = colony.eggs.indexOf(egg);
                if (eggIndex !== -1) {
                  colony.eggs.splice(eggIndex, 1);
                }
              } else {
                egg.state = "nursery";
                egg.x = ant.x;
                egg.y = ant.y;
                egg.carrierAntId = void 0;
              }
            }
          }
          colony.ants.splice(i, 1);
          colony.nest.population = Math.max(0, colony.nest.population - 1);
        }
      }
    }
  }
  processQueenMortality(colony, getNextEggId) {
    if (!colony.queen.isDead) {
      colony.queen.queenHealth = Math.max(0, colony.queen.queenHealth - 1e-4);
      if (colony.queen.queenHealth === 0) {
        colony.queen.zeroHealthElapsedSeconds = (colony.queen.zeroHealthElapsedSeconds || 0) + 0.016;
        if (colony.queen.zeroHealthElapsedSeconds >= 10) {
          colony.queen.isDead = true;
          const pendingNurseryEggs = colony.eggs.filter((e) => e.state === "nursery");
          if (pendingNurseryEggs.length > 0) {
            pendingNurseryEggs.sort((a, b) => (b.careLevel ?? 1) - (a.careLevel ?? 1));
            const promoted = pendingNurseryEggs[0];
            promoted.isRoyalCandidate = true;
            promoted.incubationSeconds = 0;
            promoted.careLevel = Math.max(promoted.careLevel ?? 1, 0.5);
          } else {
            const queenChamber = colony.chambers.find((c) => c.chamberType === "queen");
            const emergencyEgg = {
              id: getNextEggId(),
              x: queenChamber ? queenChamber.x : colony.queen.x,
              y: queenChamber ? queenChamber.y : colony.queen.y,
              incubationSeconds: 0,
              state: "nursery",
              careLevel: 0.5,
              isRoyalCandidate: true
            };
            colony.eggs.push(emergencyEgg);
          }
        }
      } else {
        colony.queen.zeroHealthElapsedSeconds = 0;
      }
    }
  }
  processEggLifecycle(colony, getNextAntId, tunnelNetwork) {
    const incubationLimit = this.config.eggIncubationSeconds || 12;
    for (let i = colony.eggs.length - 1; i >= 0; i--) {
      const egg = colony.eggs[i];
      if (egg.state === "nursery") {
        egg.careLevel = Math.max(0, (egg.careLevel ?? 1) - 2e-3);
        const speedMultiplier = 0.25 + 0.75 * Math.min(1, Math.max(0, egg.careLevel));
        egg.incubationSeconds += 0.016 * speedMultiplier;
        if (egg.incubationSeconds >= incubationLimit) {
          const isCandidate = egg.isRoyalCandidate;
          const candidateCare = egg.careLevel;
          colony.eggs.splice(i, 1);
          if (isCandidate) {
            if (candidateCare >= 0.5) {
              colony.queen.isDead = false;
              colony.queen.queenHealth = 1;
              colony.queen.zeroHealthElapsedSeconds = 0;
              colony.nest.isQueenless = false;
              const queenChamber = colony.chambers.find((c) => c.chamberType === "queen");
              if (queenChamber) {
                colony.queen.x = queenChamber.x;
                colony.queen.y = queenChamber.y;
              }
            } else {
              colony.nest.isQueenless = true;
              this.spawnAnt(colony, getNextAntId, tunnelNetwork);
              colony.nest.population += 1;
            }
          } else {
            this.spawnAnt(colony, getNextAntId, tunnelNetwork);
            colony.nest.population += 1;
          }
        }
      }
    }
  }
  processAgingAndHunger(ant, colony) {
    ant.age = (ant.age || 0) + 1;
    if (ant.age >= (this.config.workerMaxAge ?? 2e4)) {
      ant.lastDamageSource = "other";
      ant.health = 0;
      return;
    }
    ant.energy = Math.max(0, (ant.energy ?? 1) - HUNGER_DECAY_PER_TICK);
    if (colony.nest.tunnelDug) {
      const storageChamber = colony.chambers.find((c) => c.chamberType === "storage");
      if (storageChamber) {
        const distToStorage = Math.hypot(ant.x - storageChamber.x, ant.y - storageChamber.y);
        if (distToStorage <= storageChamber.width / 2 + 15 || ant.targetChamberId === 1) {
          if (ant.energy < 1 && colony.nest.foodStore > 0) {
            const needed = 1 - ant.energy;
            const restored = Math.min(needed, colony.nest.foodStore);
            ant.energy += restored;
            colony.nest.foodStore = Math.max(0, colony.nest.foodStore - restored);
          }
        }
      }
    }
    if (ant.energy <= 0) {
      ant.zeroEnergyTicks = (ant.zeroEnergyTicks || 0) + 1;
      if (ant.zeroEnergyTicks > ZERO_ENERGY_DAMAGE_TICKS) {
        ant.lastDamageSource = "other";
        this.damageAnt(ant, ZERO_ENERGY_DAMAGE_PER_TICK);
      }
    } else {
      ant.zeroEnergyTicks = 0;
    }
  }
};
export {
  ColonyLifecycle,
  CombatSystem,
  DEFAULT_CONFIG,
  HUNGER_DECAY_PER_TICK,
  PheromoneGrid,
  Simulation,
  TunnelNetwork,
  ZERO_ENERGY_DAMAGE_PER_TICK,
  ZERO_ENERGY_DAMAGE_TICKS
};
