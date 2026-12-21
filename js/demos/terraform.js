import { NODES, PLAN_OUTPUT } from './terraform-data.js';
import { esc } from './util.js';
import { CONFIG } from '../config.js';

const REPO = CONFIG.projects.terraform.repo;

export const meta = { title: 'Secure 3-Tier AWS Infrastructure (Terraform)', badge: 'Validated offline, not deployed' };

const node = (id, x, y, w, h, label, sub = '', cls = '') => `
  <g class="tf-node ${cls}" data-id="${id}" tabindex="0" role="button" aria-label="${esc(label)}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/>
    <text x="${x + w / 2}" y="${y + (sub ? h / 2 - 3 : h / 2 + 4)}" text-anchor="middle" class="tf-label">${esc(label)}</text>
    ${sub ? `<text x="${x + w / 2}" y="${y + h / 2 + 12}" text-anchor="middle" class="tf-sub">${esc(sub)}</text>` : ''}
  </g>`;

const DIAGRAM = `
<svg viewBox="0 0 860 540" class="tf-svg" role="group" aria-label="Architecture diagram. Select a component for details.">
  <defs>
    <marker id="tf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="#5b9cf2"/>
    </marker>
  </defs>

  <rect x="10" y="60" width="840" height="472" rx="12" class="tf-region"/>
  <text x="26" y="82" class="tf-boxlabel">AWS Region · ap-southeast-1</text>

  <rect x="30" y="94" width="640" height="428" rx="10" class="tf-vpc"/>
  <text x="46" y="114" class="tf-boxlabel">VPC 10.0.0.0/16</text>

  <rect x="46" y="124" width="300" height="388" rx="8" class="tf-az"/>
  <rect x="354" y="124" width="300" height="388" rx="8" class="tf-az"/>
  <text x="196" y="507" text-anchor="middle" class="tf-azlabel">ap-southeast-1a</text>
  <text x="504" y="507" text-anchor="middle" class="tf-azlabel">ap-southeast-1b</text>

  <rect x="54" y="140" width="592" height="100" rx="6" class="tf-band tf-band--public"/>
  <text x="64" y="156" class="tf-bandlabel">Public subnets</text>
  <rect x="54" y="256" width="592" height="114" rx="6" class="tf-band tf-band--app"/>
  <text x="64" y="272" class="tf-bandlabel">Private app subnets</text>
  <rect x="54" y="386" width="592" height="106" rx="6" class="tf-band tf-band--db"/>
  <text x="64" y="402" class="tf-bandlabel">Private DB subnets</text>

  <!-- connections -->
  <g class="tf-edges">
    <line x1="250" y1="26" x2="350" y2="26" marker-end="url(#tf-arrow)"/>
    <line x1="430" y1="44" x2="430" y2="76" marker-end="url(#tf-arrow)"/>
    <line x1="430" y1="104" x2="390" y2="158" marker-end="url(#tf-arrow)"/>
    <line x1="300" y1="190" x2="190" y2="300" marker-end="url(#tf-arrow)"/>
    <line x1="400" y1="190" x2="510" y2="300" marker-end="url(#tf-arrow)"/>
    <line x1="185" y1="342" x2="185" y2="420" marker-end="url(#tf-arrow)"/>
    <line x1="505" y1="342" x2="272" y2="430" marker-end="url(#tf-arrow)"/>
    <line x1="270" y1="442" x2="430" y2="442" class="tf-edge--repl"/>
    <line x1="120" y1="300" x2="120" y2="232" class="tf-edge--out" marker-end="url(#tf-arrow)"/>
    <line x1="580" y1="300" x2="580" y2="232" class="tf-edge--out" marker-end="url(#tf-arrow)"/>
  </g>
  <text x="350" y="457" text-anchor="middle" class="tf-sub">sync replication</text>

  ${node('internet', 110, 8, 140, 36, 'Public user')}
  ${node('cloudfront', 350, 8, 160, 36, 'CloudFront')}
  ${node('igw', 370, 76, 120, 28, 'Internet Gateway')}
  ${node('alb', 230, 158, 240, 34, 'Application Load Balancer', 'HTTPS termination')}
  ${node('nat', 70, 200, 110, 30, 'NAT GW (A)')}
  ${node('nat', 520, 200, 110, 30, 'NAT GW (B)')}

  <g class="tf-node tf-node--group" data-id="asg" tabindex="0" role="button" aria-label="EC2 Auto Scaling Group">
    <rect x="70" y="280" width="560" height="80" rx="8" class="tf-asg"/>
    <text x="350" y="300" text-anchor="middle" class="tf-sub">Auto Scaling Group · min 1, desired 2, max 4</text>
    <rect x="110" y="304" width="150" height="40" rx="7"/>
    <text x="185" y="329" text-anchor="middle" class="tf-label">EC2 · WordPress</text>
    <rect x="440" y="304" width="150" height="40" rx="7"/>
    <text x="515" y="329" text-anchor="middle" class="tf-label">EC2 · WordPress</text>
  </g>

  ${node('rds', 100, 420, 170, 46, 'RDS MySQL', 'Primary')}
  ${node('rds', 430, 420, 170, 46, 'RDS MySQL', 'Standby', 'tf-node--standby')}

  ${node('iam', 690, 140, 145, 64, 'IAM', 'least privilege', 'tf-node--side')}
  ${node('cloudwatch', 690, 226, 145, 64, 'CloudWatch', 'CPU alarms', 'tf-node--side')}
  ${node('sg', 690, 312, 145, 64, 'Security Groups', 'tier to tier', 'tf-node--side')}
  ${node('nacl', 690, 398, 145, 64, 'Network ACLs', 'per subnet tier', 'tf-node--side')}
</svg>`;

// docs/3TierArchitectureDiagram.png from the repo
const IMAGE = 'assets/img/projects/terraform-architecture.png';

function infoHtml(id) {
  const n = NODES[id];
  return `
    <p class="eyebrow">Component</p>
    <h3>${esc(n.title)}</h3>
    ${n.address ? `<p class="tf-addr">${esc(n.address)}</p>` : ''}
    <p>${esc(n.purpose)}</p>
    <h4>Security</h4>
    <ul class="tf-sec">${n.security.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    ${n.code ? `<h4>${REPO ? `<a href="${esc(REPO)}/blob/main/${esc(n.file)}" target="_blank" rel="noopener">${esc(n.file)} ↗</a>` : esc(n.file)}</h4><pre class="code"><code>${esc(n.code)}</code></pre>` : ''}`;
}

export function mount(root) {
  root.innerHTML = `
    <div class="tf">
      <div class="demo-tabs" role="tablist">
        <button role="tab" class="demo-tab" aria-selected="true" data-tab="diagram">System diagram</button>
        <button role="tab" class="demo-tab" aria-selected="false" data-tab="arch">Interactive code view</button>
        <button role="tab" class="demo-tab" aria-selected="false" data-tab="term">terraform plan</button>
      </div>
      <div class="tf-panel" data-panel="arch" hidden>
        <div class="tf-arch">
          <div class="tf-diagram">${DIAGRAM}<p class="demo-hint">Select any component to see how it's secured in Terraform.</p></div>
          <aside class="tf-info" aria-live="polite">${infoHtml('alb')}</aside>
        </div>
      </div>
      <div class="tf-panel" data-panel="diagram">
        <a class="tf-image" href="${IMAGE}" target="_blank" rel="noopener" title="Open full size">
          <img src="${IMAGE}" width="835" height="970" alt="System architecture: public user to CloudFront, Internet Gateway and ALB, then EC2 Auto Scaling in private subnets across two availability zones, with a Multi-AZ RDS MySQL primary and standby."></a>
        <p class="demo-hint tf-image-hint">The system architecture diagram from the repo. Select it to open it full size.</p>
      </div>
      <div class="tf-panel" data-panel="term" hidden>
        <div class="terminal">
          <div class="terminal__bar">
            <span>~/aws-3tier-wordpress-terraform</span>
            <div class="terminal__actions">
              <button class="btn btn--ghost btn--sm" data-act="replay">Replay</button>
              <button class="btn btn--ghost btn--sm" data-act="skip">Skip</button>
            </div>
          </div>
          <pre class="terminal__out" aria-live="off"></pre>
        </div>
        <p class="demo-hint">Replay of the repo's real plan, run offline with mock credentials. Attributes are left out here.${REPO ? ` <a href="${esc(REPO)}/blob/main/plan_output.txt" target="_blank" rel="noopener">Full plan output ↗</a>` : ''}</p>
      </div>
    </div>`;

  const info = root.querySelector('.tf-info');
  const diagram = root.querySelector('.tf-diagram');
  const select = (el) => {
    diagram.querySelectorAll('.tf-node.is-selected').forEach((n) => n.classList.remove('is-selected'));
    diagram.querySelectorAll(`.tf-node[data-id="${el.dataset.id}"]`).forEach((n) => n.classList.add('is-selected'));
    info.innerHTML = infoHtml(el.dataset.id);
    info.scrollTop = 0;
    // On narrow screens the details sit below the diagram.
    if (matchMedia('(max-width: 900px)').matches) info.scrollIntoView({ block: 'start' });
  };
  diagram.querySelector('.tf-node[data-id="alb"]').classList.add('is-selected');
  diagram.addEventListener('click', (e) => { const n = e.target.closest('.tf-node'); if (n) select(n); });
  diagram.addEventListener('keydown', (e) => {
    const n = e.target.closest('.tf-node');
    if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(n); }
  });

  // Terminal
  const out = root.querySelector('.terminal__out');
  let timers = [];
  let started = false;
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const lineEl = (cls) => { const d = document.createElement('div'); if (cls) d.className = `t-${cls}`; out.append(d); return d; };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function renderAll() {
    clear();
    out.innerHTML = '';
    PLAN_OUTPUT.forEach((l) => {
      if (l.cmd) lineEl('cmd').innerHTML = `<span class="t-prompt">$</span> ${esc(l.cmd)}`;
      else lineEl(l.cls).textContent = l.out || ' ';
    });
  }
  function play() {
    if (reduced) return renderAll();
    clear();
    out.innerHTML = '';
    let t = 200;
    PLAN_OUTPUT.forEach((l) => {
      if (l.cmd) {
        let el;
        at(t, () => { el = lineEl('cmd'); el.innerHTML = '<span class="t-prompt">$</span> '; });
        [...l.cmd].forEach((ch, i) => at(t + 40 + i * 28, () => { el.append(ch); out.scrollTop = out.scrollHeight; }));
        t += 40 + l.cmd.length * 28 + 450;
      } else {
        at(t, () => { lineEl(l.cls).textContent = l.out || ' '; out.scrollTop = out.scrollHeight; });
        t += l.out ? 70 : 30;
      }
    });
  }
  root.querySelector('[data-act="replay"]').addEventListener('click', play);
  root.querySelector('[data-act="skip"]').addEventListener('click', renderAll);

  // Tabs
  root.querySelector('.demo-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.demo-tab');
    if (!tab) return;
    root.querySelectorAll('.demo-tab').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    root.querySelectorAll('.tf-panel').forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
    if (tab.dataset.tab === 'term' && !started) { started = true; play(); }
  });

  return clear;
}
