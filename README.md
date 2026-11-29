# Networking portfolio prototype

A frontend-only React and TypeScript portfolio. The personal background is based on Josef Cajes's OJT résumé set; the three lab walkthroughs are clearly labeled simulated examples, not records of specific completed labs.

## Run locally

Install Node.js (a current LTS version is recommended), then run in this folder:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build, run `npm run build`; `npm run preview` serves that build locally.

## Personalize

- Edit `src/data/labs.json` to add or replace projects. Each entry feeds the gallery and shared detail template.
- Replace the illustrative `Diagram` component in `src/main.tsx` with a local screenshot or topology image. A future data field such as `image` can hold a path under `public/`.
- Review the personal information in `src/main.tsx` before sharing, and add project screenshots and links when ready. The contact email comes from the current OJT résumé set; no phone number or street address is included.
- The diagram is illustrative, not a record of a completed lab. Replace the example goal, problem, solution, test result, takeaway, and technical details with verified work.

No backend, screenshot capture, publishing integration, or contact submission is included. Data is bundled at build time; a future companion can generate the JSON and copy assets before a build. The optional Google Fonts require internet access; system fallbacks are provided.
