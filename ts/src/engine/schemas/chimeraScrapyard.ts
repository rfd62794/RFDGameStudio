// NEW: Zod schema for games/chimera_scrapyard/data.yaml, see docs/superpowers/specs/2026-10-04-engine-tooling-roadmap.md
import { z } from 'zod';
import { gameBlock, nameList, nonEmptyString } from './commonSchemas';

const partSchema = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    slot: nonEmptyString,
    health: z.number(),
    accuracy: z.number(),
    endurance: z.number(),
    power: z.number(),
    speed: z.number(),
    price: z.number(),
  })
  .passthrough();

const moveSchema = z
  .object({
    id: nonEmptyString,
    part: nonEmptyString,
    name: nonEmptyString,
    kind: nonEmptyString,
    power: z.number(),
    accuracy: z.number(),
    uses: z.number(),
    priority: z.number(),
  })
  .passthrough();

const ramSchema = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    kind: nonEmptyString,
    power: z.number(),
    accuracy: z.number(),
    uses: z.number(),
    priority: z.number(),
  })
  .passthrough();

const skillSchema = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    kind: nonEmptyString,
    uses: z.number(),
    cost: z.number(),
    value: z.number(),
    unlock_wins: z.number(),
  })
  .passthrough();

export const chimeraScrapyardDataSchema = z
  .object({
    game: gameBlock,
    part_slots: nameList,
    parts: z.array(partSchema).nonempty(),
    battle: z
      .object({
        turn_limit: z.number(),
        core_base: z.number(),
        pass_pct: z.number(),
        chest_pass_pct: z.number(),
        destroy_core_cost: z.number(),
        ram: ramSchema,
      })
      .passthrough(),
    moves: z.array(moveSchema).nonempty(),
    skills: z.array(skillSchema).nonempty(),
  })
  .passthrough();
