# afif2473.github.io

Personal portfolio of me, Afif Iqbal Adam. The site is plain HTML, CSS and JavaScript with no build step. Every push to `main` deploys it to two places:

- **GitHub Pages:** https://afif2473.github.io
- **AWS:** https://d2ce95s9evgpmf.cloudfront.net, with a serverless visitor counter. All of it is defined in Terraform, apart from the bucket that holds the Terraform state.

## Demos

Each featured project has an interactive demo that opens in a pop-up on the page:

| Project | Demo |
|---|---|
| Arcade Portal | Embeds the real live app. An offline copy is one click away, and opens by itself if the server is down: the same Vue front end and games, with the API answered in the browser. A side panel shows the API calls and tests the zip upload checks |
| Online Book Rental | The Laravel app's own Blade markup and Bootstrap theme running in the browser with sample data: login, rentals, book management, report, settings, EN/MS. A side panel shows the routes, emails, expiry job, Gate and Passport checks behind each action |
| Serverless Portfolio on AWS | This site's own setup: the system diagram, a clickable version with code from this repo, and a button that calls the live API |
| 3-Tier AWS Terraform | Clickable architecture diagram showing code from the repo, the repo's own system diagram, plus a replay of the real `terraform plan` |

## AWS architecture

![Visitors reach the site through CloudFront or GitHub Pages. CloudFront serves pages from a private S3 bucket and sends /api/* to API Gateway, Lambda and DynamoDB. GitHub Actions deploys both copies.](docs/serverless-portfolio-architecture.drawio.png)

- **Private origin:** the S3 bucket blocks public access. Only this CloudFront distribution can read it.
- **No stored AWS keys:** GitHub Actions gets temporary credentials through OIDC. Pull requests get a read-only role that can plan. Only `main` can apply.
- **Accurate counts:** the counter uses an atomic DynamoDB `ADD`, so simultaneous visits aren't lost. Each browser session counts once.
- **Low cost:** the API and database are billed per request, and API Gateway limits the request rate. A budget sends an email if costs rise.
- **Fails quietly:** if the API doesn't answer, the counter stays hidden and the rest of the site still works.
- **One counter for both sites:** GitHub Pages calls the same API. The API's CORS rule allows only that origin.

To edit the diagram, open [docs/cloud-architecture.drawio](docs/cloud-architecture.drawio) in draw.io, export it as PNG over the image in `docs/`, and copy that to `assets/img/projects/serverless-architecture.png` for the site.

## Project layout

| Path | Contents |
|---|---|
| `index.html`, `css/`, `js/`, `assets/` | The site |
| `demos/`, `js/demos/` | Project demos |
| `backend/visits.py` | Visitor counter Lambda |
| `infra/` | Terraform for everything on AWS |
| `.github/workflows/` | One deploy workflow for GitHub Pages, one for AWS |
| `tools/` | Local server and scripts that generate demo data |

## Run locally

```bash
python3 tools/serve.py
# open http://localhost:8080
```

ES modules don't load from `file://`, so use a local server. The visitor counter stays hidden locally because there is no API.

## Edit content

- Links (LinkedIn, repos, Arcade live URL): `js/config.js`
- Page text: `index.html`
- Terraform descriptions: `js/demos/terraform-data.js`. Code and plan: run `python3 tools/build-terraform-data.py <path to the Terraform repo>` after changing the repo
- Book Rental: the app is in `demos/book-planet/` (`seed` in `app.js` holds the sample data). Translations: run `python3 tools/build-book-planet-lang.py <path to online-book-rental>`
- Serverless Portfolio code: run `python3 tools/build-cloud-source.py` after changing `infra/` or `backend/`
- Arcade offline demo: run `python3 tools/build-arcade-offline.py` after deploying a new version of the portal. `demos/arcade/api.js` is the stand-in API
- Photo: `assets/img/profile.jpg`. Until it exists, initials are shown. Card images: `assets/img/projects/`
- Terraform diagram: replace `assets/img/projects/terraform-architecture.png`.

## Deploy

Both workflows first syntax-check the JavaScript and check that local links exist.

| Workflow | Push to `main` | Pull request |
|---|---|---|
| `deploy.yml` | Publishes to GitHub Pages | Doesn't run |
| `deploy-aws.yml` | Applies Terraform, uploads the site to S3 and clears the CloudFront cache | Shows the Terraform plan and changes nothing |

To plan infrastructure changes locally, with AWS credentials set up:

```bash
cd infra
export TF_VAR_alert_email="you@example.com"
terraform init
terraform plan
```

## Embedding the live Arcade Portal

The live URL must be `https`, and the server must not send `X-Frame-Options` or a `frame-ancestors` rule that excludes this site. It currently sends neither. To allow only the two copies of this site to embed it, add this to its Nginx config:

```nginx
add_header Content-Security-Policy "frame-ancestors 'self' https://afif2473.github.io https://d2ce95s9evgpmf.cloudfront.net" always;
```

If the server does not answer within 8 seconds, the pop-up switches to the offline demo.
