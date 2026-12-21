// This site's own AWS setup: a clickable diagram with code from the repo, and a live call to the API.
import { CONFIG } from '../config.js';
import { SOURCE } from './cloud-source.js';
import { esc } from './util.js';

const { repo: REPO, liveUrl: LIVE } = CONFIG.projects.cloud;
const API = CONFIG.visitsApi[location.hostname] || '/api/visits';

export const meta = { title: 'Serverless Portfolio on AWS', badge: LIVE ? 'Live on AWS' : 'Source and design' };

const INFO = {
  visitor: { title: 'Visitor', purpose: 'Opens this site from GitHub Pages or from CloudFront. Both copies are deployed by the same push and show the same visit counter.', points: ['HTTPS on both addresses', 'Counted once per browser session'] },
  pages: { title: 'GitHub Pages', purpose: 'The main copy of the site, deployed by its own workflow. It has no backend, so the visitor\'s browser calls the counter API on CloudFront.', points: ['The API allows only this origin through CORS', 'If the API is down, the counter hides and the site still works'] },
  cloudfront: { title: 'CloudFront distribution', purpose: 'Runs at AWS edge locations worldwide, not in one region. One address for everything: /api/* goes to API Gateway and is never cached, all other paths go to S3 and are cached at the edge.', points: ['Redirects pages to HTTPS', 'Adds security headers to pages', 'Reads the bucket through Origin Access Control'] },
  s3: { title: 'S3 site bucket', purpose: 'Holds the HTML, CSS, JavaScript and images.', points: ['Block Public Access is on', 'Only this CloudFront distribution can read it, checked by its ARN'] },
  apigw: { title: 'API Gateway (HTTP API)', purpose: 'Passes GET and POST /api/visits to Lambda.', points: ['Limited to 5 requests a second, with bursts of 10', 'CORS allows one origin'] },
  lambda: { title: 'Lambda function', purpose: 'POST adds one visit and returns the total. GET only returns the total.', points: ['An atomic ADD, so simultaneous visits are all counted', 'Its role can read and update one table and write to one log group'] },
  dynamodb: { title: 'DynamoDB table', purpose: 'Stores the counter as a single item.', points: ['On-demand billing: nothing to pay when idle'] },
  cloudwatch: { title: 'CloudWatch', purpose: 'Keeps the Lambda logs for 14 days and raises an alarm on any error in a 5-minute window.', points: ['Sends another email when the error clears'] },
  sns: { title: 'SNS topic', purpose: 'Emails the alarms.', points: ['The address is a GitHub secret, not in the code'] },
  budget: { title: 'AWS Budgets', purpose: 'An account-wide service, not tied to a region. Emails when the account is on track to pass 80% of $5 in a month, or has passed $5.', points: ['Counts usage before free credits, so credits can\'t hide a cost'] },
  iam: { title: 'IAM roles for GitHub', purpose: 'IAM is global. GitHub Actions swaps its OIDC token for temporary AWS credentials. There are no AWS keys to leak.', points: ['Pull requests get a role that can only read and plan', 'Only the main branch of this repo can use the apply role'] },
  state: { title: 'Terraform state', purpose: 'A separate S3 bucket, so a laptop and GitHub Actions share the same state.', points: ['Versioned and private', 'A lock file stops two applies at once'] },
  push: { title: 'Push to main', purpose: 'One push deploys the infrastructure, the AWS site and GitHub Pages.', points: ['A pull request only shows the plan'] },
  actions: { title: 'GitHub Actions', purpose: 'Checks the JavaScript, the Lambda and local links, then runs Terraform and uploads the site.', points: ['One deploy at a time, never cancelled halfway'] },
  terraform: { title: 'Terraform', purpose: 'Creates everything in the AWS box except its own state bucket.', points: ['Applies exactly the plan it just made'] },
  sync: { title: 'Upload and invalidate', purpose: 'Copies changed files to S3, then clears the CloudFront cache so visitors get the new version.', points: ['Uploads only the site, not the infrastructure code'] },
};

// Exported from docs/cloud-architecture.drawio
const IMAGE = 'assets/img/projects/serverless-architecture.png';

const node = (id, x, y, w, label, sub, cls = '') => `
  <g class="tf-node ${cls}" data-id="${id}" tabindex="0" role="button" aria-label="${esc(label)}">
    <rect x="${x}" y="${y}" width="${w}" height="50" rx="7"/>
    <text x="${x + w / 2}" y="${y + 22}" text-anchor="middle" class="tf-label">${esc(label)}</text>
    <text x="${x + w / 2}" y="${y + 38}" text-anchor="middle" class="tf-sub">${esc(sub)}</text>
  </g>`;
const line = (x1, y1, x2, y2, cls = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}" marker-end="url(#cl-arrow)"/>`;

const DIAGRAM = `
<svg viewBox="0 0 860 560" class="tf-svg" role="group" aria-label="Architecture diagram. Select a component for details.">
  <defs><marker id="cl-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#5b9cf2"/></marker></defs>
  <rect x="10" y="72" width="840" height="342" rx="12" class="tf-az"/>
  <text x="834" y="89" text-anchor="end" class="tf-boxlabel">AWS Cloud</text>
  <text x="180" y="112" text-anchor="end" class="tf-azlabel">Global</text>
  <rect x="258" y="96" width="584" height="308" rx="10" class="tf-region"/>
  <text x="828" y="113" text-anchor="end" class="tf-boxlabel">Region · ap-southeast-2 (Sydney)</text>
  <rect x="10" y="450" width="840" height="100" rx="12" class="tf-vpc"/>
  <text x="26" y="470" class="tf-boxlabel">Deploy (GitHub)</text>
  <g class="tf-edges">
    ${line(170, 33, 270, 33)}
    ${line(80, 58, 80, 180)}
    ${line(190, 192, 270, 145)}
    ${line(190, 220, 270, 251)}
    ${line(430, 255, 480, 255)}
    ${line(630, 255, 680, 255)}
    ${line(555, 280, 555, 340)}
    ${line(630, 365, 680, 365)}
    ${line(170, 507, 270, 507)}
    ${line(300, 482, 180, 390)}
    ${line(430, 507, 480, 507)}
    ${line(630, 507, 680, 507)}
    ${line(555, 482, 555, 416)}
    ${line(755, 482, 755, 416)}
  </g>
  <text x="224" y="190" class="tf-sub">pages</text>
  <text x="90" y="150" class="tf-sub">pages and /api/*</text>
  <text x="248" y="262" text-anchor="end" class="tf-sub">/api/*</text>
  <text x="565" y="435" class="tf-sub">creates the AWS box</text>
  <text x="765" y="435" class="tf-sub">files</text>
  <text x="205" y="435" text-anchor="end" class="tf-sub">OIDC, no stored keys</text>
  ${node('visitor', 20, 8, 150, 'Visitor', 'browser')}
  ${node('pages', 270, 8, 160, 'GitHub Pages', 'main copy of the site')}
  ${node('cloudfront', 30, 180, 160, 'CloudFront', 'HTTPS and cache')}
  ${node('s3', 270, 120, 160, 'S3', 'private site bucket')}
  ${node('state', 480, 120, 150, 'S3', 'Terraform state', 'tf-node--side')}
  ${node('budget', 30, 260, 160, 'AWS Budgets', 'cost emails', 'tf-node--side')}
  ${node('apigw', 270, 230, 160, 'API Gateway', 'HTTP API')}
  ${node('lambda', 480, 230, 150, 'Lambda', 'Python')}
  ${node('dynamodb', 680, 230, 150, 'DynamoDB', 'visit counter')}
  ${node('iam', 30, 340, 160, 'IAM', 'plan and apply roles', 'tf-node--side')}
  ${node('cloudwatch', 480, 340, 150, 'CloudWatch', 'logs and alarm', 'tf-node--side')}
  ${node('sns', 680, 340, 150, 'SNS', 'alarm emails', 'tf-node--side')}
  ${node('push', 30, 482, 140, 'git push', 'main branch')}
  ${node('actions', 270, 482, 160, 'GitHub Actions', 'checks')}
  ${node('terraform', 480, 482, 150, 'Terraform', 'plan and apply')}
  ${node('sync', 680, 482, 150, 'S3 sync', 'and cache clear')}
</svg>`;

function infoHtml(id) {
  const n = INFO[id];
  const s = SOURCE[id];
  return `
    <p class="eyebrow">Component</p>
    <h3>${esc(n.title)}</h3>
    <p>${esc(n.purpose)}</p>
    <h4>Good to know</h4>
    <ul class="tf-sec">${n.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    ${s ? `<h4><a href="${esc(REPO)}/blob/main/${esc(s.file)}" target="_blank" rel="noopener">${esc(s.file)} ↗</a></h4><pre class="code"><code>${esc(s.code)}</code></pre>` : ''}`;
}

export function mount(root) {
  root.innerHTML = `
    <div class="tf">
      <div class="demo-tabs" role="tablist">
        <button role="tab" class="demo-tab" aria-selected="true" data-tab="diagram">System diagram</button>
        <button role="tab" class="demo-tab" aria-selected="false" data-tab="arch">Interactive code view</button>
        <button role="tab" class="demo-tab" aria-selected="false" data-tab="api">Call the live API</button>
      </div>
      <div class="tf-panel" data-panel="diagram">
        <a class="tf-image tf-image--wide" href="${IMAGE}" target="_blank" rel="noopener" title="Open full size">
          <img src="${IMAGE}" width="1440" height="985" alt="System architecture. Visitors reach the site through CloudFront or GitHub Pages. CloudFront serves pages from a private S3 bucket and sends /api/* to API Gateway, Lambda and DynamoDB. GitHub Actions deploys both copies."></a>
        <p class="demo-hint tf-image-hint">A is loading a page, B is an API call, C is a deploy. Select the diagram to open it full size.</p>
      </div>
      <div class="tf-panel" data-panel="arch" hidden>
        <div class="tf-arch">
          <div class="tf-diagram">${DIAGRAM}<p class="demo-hint">Select any component to see what it does and the code behind it.</p></div>
          <aside class="tf-info" aria-live="polite">${infoHtml('cloudfront')}</aside>
        </div>
      </div>
      <div class="tf-panel" data-panel="api" hidden>
        <p>This sends a real request through CloudFront, API Gateway, Lambda and DynamoDB. It reads the visit count without changing it.</p>
        <p><button class="btn btn--primary btn--sm" data-call>GET /api/visits</button></p>
        <pre class="code cloud-out" aria-live="polite">Press the button to send the request.</pre>
        <p class="demo-hint">The first call can be slower because Lambda may have to start up.</p>
      </div>
    </div>`;

  const info = root.querySelector('.tf-info');
  const diagram = root.querySelector('.tf-diagram');
  const select = (el) => {
    diagram.querySelector('.tf-node.is-selected')?.classList.remove('is-selected');
    el.classList.add('is-selected');
    info.innerHTML = infoHtml(el.dataset.id);
    info.scrollTop = 0;
    // On narrow screens the details sit below the diagram.
    if (matchMedia('(max-width: 900px)').matches) info.scrollIntoView({ block: 'start' });
  };
  diagram.querySelector('[data-id="cloudfront"]').classList.add('is-selected');
  diagram.addEventListener('click', (e) => { const n = e.target.closest('.tf-node'); if (n) select(n); });
  diagram.addEventListener('keydown', (e) => {
    const n = e.target.closest('.tf-node');
    if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(n); }
  });

  const out = root.querySelector('.cloud-out');
  const button = root.querySelector('[data-call]');
  button.addEventListener('click', async () => {
    button.disabled = true;
    out.textContent = 'Sending…';
    const start = performance.now();
    try {
      const res = await fetch(API, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      out.textContent = `GET ${new URL(API, location.href).href}\nHTTP ${res.status} in ${Math.round(performance.now() - start)} ms\n\n${JSON.stringify(body, null, 2)}`;
    } catch {
      out.textContent = 'The API did not answer. It may be switched off, or not available from this address.';
    }
    button.disabled = false;
  });

  root.querySelector('.demo-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.demo-tab');
    if (!tab) return;
    root.querySelectorAll('.demo-tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    root.querySelectorAll('.tf-panel').forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
  });
}
