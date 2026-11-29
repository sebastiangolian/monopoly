# Monopoly

Monopoly progressive web app built with React, TypeScript and Vite. Deployed to GitHub Pages at `/monopoly/`.

## Development

```sh
npm install
npm run dev      # start the dev server
npm run build    # type-check and build for production (output in dist/)
npm run preview  # preview the production build locally
```

## Deployment

Every push to `main` triggers `.github/workflows/deploy.yml`, which builds the app and publishes it to GitHub Pages.
The repository must have Pages enabled with **Source: GitHub Actions** (Settings → Pages). If the deploy job fails with `Failed to create deployment (status: 404)`, Pages is not enabled yet:

```sh
gh api -X POST repos/<owner>/monopoly/pages -f build_type=workflow
```

The app is then served at `https://<owner>.github.io/monopoly/`.

## PWA

`vite-plugin-pwa` generates the web manifest and the service worker during `npm run build`.
