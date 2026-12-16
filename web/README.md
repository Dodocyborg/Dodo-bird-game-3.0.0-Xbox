# Dodo Bird 3D: Extinction Protocol (PC Web Edition)

Browser version of the Xbox Dodo Bird game, built with Three.js, HTML, CSS and JSON. No install or build step.

## Run locally

Serve the `web/` folder with any static server (opening `index.html` as a file will not work):

```
cd web
python -m http.server 8080
```

Then open http://localhost:8080.

## Host on GitHub Pages

`.github/workflows/pages.yml` deploys `web/` on every push to `main`. In the repo settings, set **Pages > Source** to **GitHub Actions** once.

## Modes

- **Survival:** endless enemy waves with a Void Overlord boss every 5th wave. Level up to pick upgrade cards.
- **Free Roam:** explore the procedural world. Press Enter for chat commands (`/procedural`, `/biome`, `/time`, `/seed`, `/heal`, `/help`).

## Controls

| Action | Keyboard / mouse | Xbox controller |
| --- | --- | --- |
| Move / look | WASD / mouse | Left / right stick |
| Shoot / aim | Left / right click | RT / LT |
| Jump, flap, glide | Space (tap twice, hold) | A |
| Sprint / dash / ground pound | Shift / Q / E | L3 / B / X |
| Weapons | 1-4, mouse wheel | LB / RB / Y |
| Pause | Esc | Menu |

## Economy (play money only)

- **Golden Feathers** are earned from runs. **Dodo Bucks** come from achievements, bosses, wave 10 and daily rewards. Neither can be bought with real money.
- **Shop:** skins, permanent weapons and perks. **Marketplace:** daily deals, bundles and skin resale.
- **Bank:** wallet and vault, hourly interest, currency exchange, 7-day login rewards and transaction history.
- **Fees:** every purchase, sale and exchange sends 5% to the Dev Fee account and 2% to the Company account. Totals show in the Bank.

## Editing the game

All tuning lives in `data/*.json`: `config` (player, waves, world, `supportUrl`), `biomes`, `enemies`, `weapons`, `upgrades`, `achievements`, `tips`, `shop` and `bank` (rates, interest, fees, daily rewards).

Set `supportUrl` in `data/config.json` to a Ko-fi, Patreon or itch.io link to enable the **Support the Dev** button.
