# Networking portfolio prototype

A frontend-only React and TypeScript portfolio. The personal background is based on Josef Cajes's OJT résumé set. Five interactive labs use topology and selected saved configuration data extracted from Packet Tracer files. An earlier OSPF diagram and three illustrative examples remain in the additional examples section.

## Run locally

Install Node.js (a current LTS version is recommended), then run in this folder:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build, run `npm run build`; `npm run preview` serves that build locally.

The repository currently includes tracked `node_modules` files from Windows. On another operating system, reinstall the dependencies for that platform before running Vite; `npm ci` replaces the existing `node_modules` directory, including those tracked files. Run `npm test` to check the topology data, configuration excerpts, and walkthrough references.

The layout adapts to phone, tablet, and desktop widths. Social previews use the Open Graph and X card tags in `index.html` and the image in `public/portfolio-social-preview.png`. Update the canonical and share URLs there if the production domain changes. Check the published site in iPhone Safari and Android Chrome as well as in social apps' in-app browsers.

The Projects page is available at `#projects`; each interactive lab also has its own shareable link. These hash-based routes work with browser back, forward, and refresh on static hosting without server-side rewrite rules.

Choose two devices in a featured lab to play an illustrated ping, including two PCs. The envelope crosses each link in 0.5 seconds. Visitors can pause or replay the animation, and their selections stay in memory for the current lab view. The example reply retraces the physical path. Reduced-motion settings remove the envelope movement.

## Personalize

- The five featured labs live in `src/data/packet-labs.json`. Each entry includes its source filename and a SHA-256 fingerprint, the logical network devices and cable endpoints, selected configuration excerpts, and guided steps. The original `.pkt` files are not bundled into the website.
- The featured lab data is a **saved snapshot**, not a live connection to Packet Tracer. Changes to a `.pkt` file do not automatically update the website. The map omits power-distribution objects, and configuration excerpts omit credentials and unrelated defaults.
- Edit `src/data/labs.json` to change the earlier diagram-based and illustrative examples.
- Update `src/data/ospf-topology.json` to change the OSPF map's devices, addresses, links, or example paths, and `src/data/ospf-mobile-layout.json` to adjust their positions on phones. The original supplied screenshot is in `src/assets/ospf-packet-tracer-reference.png`.
- The walkthroughs illustrate saved configurations and possible paths, not live packet delivery or verified routing decisions. Add routing-table output and test evidence before making claims about actual route selection or connectivity.
- Replace the other illustrative `Diagram` placeholders in `src/main.tsx` with your own lab topologies or screenshots when ready.
- Review the personal information in `src/main.tsx` before sharing, and add project screenshots and links when ready. The contact email comes from the current OJT résumé set; no phone number or street address is included.
- The other examples are illustrative, not records of completed labs. Replace their goals, problem, solution, test result, takeaway, and technical details with verified work.

No backend, live Packet Tracer connection, publishing integration, or contact submission is included. Data is bundled at build time. The optional Google Fonts require internet access; system fallbacks are provided.

## Public visit counter

The footer shows approximate real browsing sessions counted after activation, not individual people or historical visits. The Redis value stores real counted sessions only. It uses a random per-tab session ID in session storage and an atomic Redis increment with 24-hour deduplication. No cookies, raw IP addresses, names or identities are stored by the counter. A keyed hash of the incoming IP expires after 60 seconds and limits rapid new session counts (30/minute per IP); it is never sent to the client. Preview deployments do not increment the production total. This limits casual inflation, not all bot traffic or denial-of-service attacks.

Before publishing, connect a dedicated free Upstash Redis database to this Vercel project via Marketplace (choose the Free plan, no credit card or upgrades). It supplies server-only `KV_REST_API_URL` and `KV_REST_API_TOKEN`; alternatively use `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Never put credentials in the browser, committed files or VITE-prefixed variables. The Vercel Function `/api/visits` returns the shared count. If storage is unavailable, the site shows — rather than a fictional value. No count is collected from past visits.
