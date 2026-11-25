# priority-map-demo

Standalone interview build of the Product Development Priority Map. Started Nov 24, 2026 as a snapshot of `musical-octo-carnival/experiments/02-design-priority-map`.

**Never touch the monorepo version.** That one powers the portfolio (prioritymap.bellwetherdesigns.io) and stays as is until Bernardo chooses to update it. All new work happens here.

## What this is

A static frontend: `index.html`, `styles.css`, `app.js`, plain JS, no build step. Data ships as static JSON in `data/`. No database, no API functions, no password gate (Atrium is fictional and all data is synthetic, so the link is open).

## Rules

- **This repo is the code lane.** Work runs in three parallel lanes (code, deck, words) with a foreman coordinating. Only the code lane edits `app.js`, `styles.css`, `data/` and `pipeline/`. End each task with a short STATUS block (done, commit, screenshot paths, hours, blockers) for the foreman.
- **The hero diagram is a placeholder** Bernardo is revising. Don't polish or rebuild it.
- **Do not start servers or tunnels yourself.** If a preview or public link is needed, say so and stop. Bernardo starts them from his own shell (`cc`, `devup`, `tunnel`).
- **Cache busting:** JS and CSS bust on the `?v=` string in `index.html`, not on file contents. Bump the tag on the line for the file you edited.
- **Deploy:** connected to Vercel via Git. `git push origin main` deploys. Never use `vercel deploy` or `vercel --prod` from the CLI. (Vercel project and domain get set up last.)
- **Honesty:** keep the footer note that Atrium is fictional and the data is synthetic. Never add real client names from the original project.

## Design rules for the matrix

- Position is the ranking. Color is the surface. Dot size is the number of unique accounts asking.
- Dots carry no numbers or codes. Names show on hover and in the card.
- Dots never overlap, and no state of a dot (resting, hovered, selected with its ring, or its hover label) ever crosses the chart border. The collision pass works in pixels: every pair has room for one dot at full selected size (1.3x plus ring) next to the other at rest, and edges keep 6px clear of each dot's largest state. Hover labels flip below near the top and pin left or right near the sides.
- First load shows the recommendation with no clicks: its surface pill is filled, other surfaces dim, and on desktop (1024px+) its card opens in the side panel. Phones skip the auto-open because the panel covers the screen.
- With the panel open on desktop, the page narrows to fit beside it rather than sliding under it.
- The banner follows selection: it shows the recommended priority by default, switches to "Selected cluster" (with a "Back to the recommendation" link) when any cluster is selected, and returns to the recommendation when the panel closes. Every way of selecting a cluster goes through `selectCluster()`.
- The recommendation goes to urgent items first, then the best impact-to-effort ratio. IDs never break ties.
- Urgent is a **visible PM override**, never hidden: amber flag on the dot (and in the legend), "PM override" tag plus "Why the PM moved this up" on the card, and a banner line naming the map's own pick (linked) when the override beats it. Who set it and why live in `pipeline/seed_clusters.json` (`urgent_set_by`, `urgent_reason`).
- Promoted feedback gets deterministic placeholder scores (surface average), shown dashed and tagged "estimated, needs review."
