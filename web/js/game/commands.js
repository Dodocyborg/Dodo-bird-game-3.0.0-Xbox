const HELP = '/procedural [seed] - new world  |  /biome <name|auto>  |  /time <day|night>  |  /heal  |  /seed  |  /fps';

export function runCommand(game, text) {
  const hud = game.hud;
  const [cmd, ...args] = text.trim().split(/\s+/);
  const arg = (args[0] || '').toLowerCase();
  switch (cmd.toLowerCase()) {
    case '/help': hud.chat(HELP, '#9fd3ff'); break;
    case '/procedural':
    case '/regen': {
      const seed = args[0] && /^\d+$/.test(args[0]) ? Number(args[0]) : null;
      game.regenerateWorld(seed);
      break;
    }
    case '/seed': hud.chat(`World seed: ${game.world.seed}`, '#9fd3ff'); break;
    case '/biome': {
      if (!arg || arg === 'auto' || arg === 'off') { game.world.setOverride(null); hud.chat('Biome lock removed.', '#9fd3ff'); break; }
      const b = game.data.biomes.find((x) => x.id === arg || x.name.toLowerCase().startsWith(arg));
      if (!b) { hud.chat(`Unknown biome. Try: ${game.data.biomes.map((x) => x.id).join(', ')}`, '#ff8a8a'); break; }
      game.world.setOverride(b.id);
      game.snapPlayerToGround();
      hud.chat(`World locked to ${b.name}.`, '#9fd3ff');
      break;
    }
    case '/time': {
      const map = { day: 0.25, noon: 0.25, dawn: 0.06, dusk: 0.46, night: 0.75, midnight: 0.75 };
      const t = map[arg] ?? Number(arg);
      if (Number.isFinite(t)) { game.sky.time = ((t % 1) + 1) % 1; hud.chat(`Time set to ${game.sky.label}.`, '#9fd3ff'); }
      else hud.chat('Usage: /time day|night|dawn|dusk|0-1', '#ff8a8a');
      break;
    }
    case '/heal':
      if (game.mode === 'explore') { game.player.heal(9999); hud.chat('Fully healed.', '#5cff9a'); }
      else hud.chat('/heal only works in Free Roam.', '#ff8a8a');
      break;
    case '/fps': game.save.settings.showFps = !game.save.settings.showFps; game.save.save(); game.applySettings(); break;
    default: hud.chat(`Unknown command "${cmd}". Type /help`, '#ff8a8a');
  }
}
