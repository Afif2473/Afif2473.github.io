# afif2473.github.io

Personal portfolio of Afif Iqbal Adam. It is plain HTML, CSS and JavaScript with no build step, hosted free on GitHub Pages and deployed by GitHub Actions.

Each featured project has an interactive demo that opens in a pop-up on the page:

| Project | Demo |
|---|---|
| Arcade Portal | Embeds the real live app. An offline version (mini-game, leaderboard, upload validator with the server's rules) is one click away, and opens by itself if the server is down |
| Online Book Rental | The Laravel app's own Blade markup and Bootstrap theme running in the browser with sample data: login, rentals, book management, report, settings, EN/MS. A side panel shows the routes, emails, expiry job, Gate and Passport checks behind each action |
| 3-Tier AWS Terraform | Clickable architecture diagram showing code from the repo, the repo's own system diagram, plus a replay of the real `terraform plan` |

## Run locally

```bash
python3 tools/serve.py
# open http://localhost:8080
```

ES modules don't load from `file://`, so use a local server.

## Edit content

- Links (LinkedIn, repos, Arcade live URL): `js/config.js`
- Page text: `index.html`
- Terraform descriptions: `js/demos/terraform-data.js`. Code and plan: run `python3 tools/build-terraform-data.py <path to the Terraform repo>` after changing the repo
- Book Rental: the app is in `demos/book-planet/` (`seed` in `app.js` holds the sample data). Translations: run `python3 tools/build-book-planet-lang.py <path to online-book-rental>`
- Photo: `assets/img/profile.jpg`. Until it exists, initials are shown. Card images: `assets/img/projects/`
- Terraform diagram: replace `assets/img/projects/terraform-architecture.png`.

## Deploy

1. Create a public repo named `Afif2473.github.io`.
2. Push this folder to its `main` branch.
3. In the repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.

Every push to `main` runs `.github/workflows/deploy.yml`. It syntax-checks the JS, checks local links, then publishes to https://afif2473.github.io/.

## Embedding the live Arcade Portal

The live URL must be `https`, and the server must not send `X-Frame-Options` or a `frame-ancestors` rule that excludes this site. It currently sends neither. To allow only this site to embed it, add this to its Nginx config:

```nginx
add_header Content-Security-Policy "frame-ancestors 'self' https://afif2473.github.io" always;
```

If the server does not answer within 8 seconds, the pop-up switches to the offline demo.
