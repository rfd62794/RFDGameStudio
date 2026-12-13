/**
 * Usage (from ts/):
 *   npm run new-game -- <name>                    create ts/src/games/<id>/ (a playable starter) and ts/tests/test_<id>_starter.ts
 *   npm run new-game -- "Orb Dash" --label "Orb Dash"   the id is made from the name: orb_dash
 *   npm run new-game -- <name> --dry-run          list the files without writing them
 * The game appears in the arcade on the next `npm run dev` (games/registry.ts finds every config.ts).
 */
import { planNewGame, toId, writePlan } from './newGame';

function main(argv: string[]): number {
  const dry = argv.includes('--dry-run');
  const li = argv.indexOf('--label');
  const label = li >= 0 ? argv[li + 1] : undefined;
  const positional = argv.filter((a, i) => !a.startsWith('--') && !(li >= 0 && i === li + 1));
  if (positional.length !== 1) {
    console.error('usage: npm run new-game -- <name> [--label "Display Name"] [--dry-run]');
    return 2;
  }
  const id = toId(positional[0]);
  try {
    const files = planNewGame({ id, label });
    if (!dry) writePlan(files);
    for (const f of files) console.log(`${dry ? 'would write' : 'wrote'} ts/${f.path}`);
    console.log(`\nNext:\n  npm run dev                                   # open the arcade and play "${label ?? id}"\n  npx vitest run tests/test_${id}_starter.ts       # its rules tests\n  npm run a2ui:build                            # after editing src/games/${id}/ui/*.yaml\nSee src/games/${id}/README.md and docs/GAME_TOOLKIT.md.`);
    return 0;
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    return 1;
  }
}

process.exit(main(process.argv.slice(2)));
