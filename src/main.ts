import {
  BadgeCheck,
  ExternalLink,
  FileSignature,
  Menu,
  Play,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  createIcons,
} from 'lucide';

import './styles.css';
import { HYPERICUM_KAT, SHIPOVNIK_KAT } from './fixtures';
import { buildTeachingHypertree, type HypertreeNode } from './hypericum/hypertree';
import {
  createSternTranscript,
  deriveFiatShamirChallenge,
  TEACHING_INSTANCE,
  TEACHING_SECRET,
  verifySternOpening,
  type Bit,
  type SternChallenge,
  type SternTranscript,
} from './shipovnik/stern';
import { randomPermutation } from './uniform';
import { EvidenceBinding } from './ui/evidence-binding';
import { ReferenceWorkerClient } from './ui/worker-client';

interface ReferenceResult {
  passed?: boolean;
  verified?: boolean;
  accepted?: boolean;
  signatureBytes?: number;
  signatureHash?: string;
  changedByte?: number;
}

type Tone = 'idle' | 'running' | 'pass' | 'fail' | 'alarm';

const shipovnikMaximum = 1_072_662;
const signatureSizes = [
  { label: 'SLH-DSA-SHA2-128s', bytes: 7_856, bar: 'slh' },
  { label: 'Hypericum m_128_20', bytes: HYPERICUM_KAT.signatureBytes, bar: 'hyper' },
  { label: 'Shipovnik fixture', bytes: SHIPOVNIK_KAT.signatureBytes, bar: 'ship' },
  { label: 'Shipovnik maximum', bytes: shipovnikMaximum, bar: 'max' },
];

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app mount point');

app.innerHTML = `
  <div class="page-shell">
    <div class="cl-hero">
      <div class="cl-hero-main">
        <h1 class="cl-hero-title">TC26 Pair</h1>
        <p class="cl-hero-sub">Shipovnik &middot; Hypericum &middot; Streebog</p>
        <p class="cl-hero-desc">Run the QApp reference verifiers, open one Stern proof round, and trace Streebog through a Hypericum-style hash tree.</p>
      </div>
      <aside class="cl-hero-why" aria-label="Why it matters">
        <span class="cl-hero-why-label">WHY IT MATTERS</span>
        <p class="cl-hero-why-text">Quantum computers already exist. Even a fault-tolerant one may be too small or slow for Q-Day, when it could forge signatures for deployed keys such as RSA. These signatures run on ordinary computers and aim to resist such forgeries. This pair puts a national hash inside a familiar stateless tree and turns a code-based proof into a signature.</p>
      </aside>
    </div>

    <!-- The exhibit strip: one numbered tab per exhibit. The number is aria-hidden, so each tab is named by its title. -->
    <nav class="exhibit-strip" role="tablist" aria-label="TC26 signature labs">
      <button class="exhibit-strip-item is-active" id="tab-shipovnik" role="tab" aria-selected="true" aria-controls="panel-shipovnik" data-pane="shipovnik"><span class="exhibit-strip-num" aria-hidden="true">01</span> Shipovnik</button>
      <button class="exhibit-strip-item" id="tab-hypericum" role="tab" aria-selected="false" aria-controls="panel-hypericum" data-pane="hypericum" tabindex="-1"><span class="exhibit-strip-num" aria-hidden="true">02</span> Hypericum</button>
      <button class="exhibit-strip-item" id="tab-mirror" role="tab" aria-selected="false" aria-controls="panel-mirror" data-pane="mirror" tabindex="-1"><span class="exhibit-strip-num" aria-hidden="true">03</span> The Mirror</button>
    </nav>

    <section class="pane" id="panel-shipovnik" role="tabpanel" aria-labelledby="tab-shipovnik">
      <div class="pane-heading">
        <div>
          <p class="eyebrow">Code-based zero knowledge</p>
          <h2>One challenge opens two commitments.</h2>
          <p class="pane-intro">A prover commits to three linked views of a secret low-weight vector — the error vector whose syndrome is public. The verifier chooses one of three challenges uniformly. Each response opens two commitments and leaves one hidden. Fiat-Shamir derives the challenge from the message and commitments.</p>
        </div>
        <div class="kat-badge is-running" id="ship-kat-badge" data-state="running" role="status" aria-live="polite">
          <span class="kat-mark">RUN</span><span>QApp KAT loading</span>
        </div>
      </div>

      <div class="stern-workbench">
        <div class="stern-stage">
          <div class="section-label"><span>01</span> Commit</div>
          <div class="commit-grid" id="commit-grid" role="group" aria-label="Three Streebog commitments"></div>
          <button class="button button-secondary" id="new-round" type="button">
            <i data-lucide="refresh-cw" aria-hidden="true"></i><span class="button-label">New commitments</span>
          </button>
        </div>

        <div class="stern-stage">
          <div class="section-label"><span>02</span> Challenge</div>
          <div class="challenge-picker" role="group" aria-label="Choose a Stern challenge">
            <button type="button" class="challenge-button" data-challenge="0" aria-pressed="false"><span>0</span> permutation + mask</button>
            <button type="button" class="challenge-button" data-challenge="1" aria-pressed="false"><span>1</span> permutation + masked secret</button>
            <button type="button" class="challenge-button" data-challenge="2" aria-pressed="false"><span>2</span> two permuted vectors</button>
          </div>
        </div>

        <div class="stern-stage response-stage">
          <div class="section-label"><span>03</span> Response</div>
          <div class="response-copy" id="stern-response">The commitments are sealed. Choose one branch for the verifier to open.</div>
          <div class="status status-idle" id="stern-status" role="status" aria-live="polite">
            <span class="status-mark">WAIT</span>
            <span><strong>No challenge checked</strong><small>Choose a challenge to check two commitments.</small></span>
          </div>
        </div>
      </div>

      <div class="proof-actions" role="group" aria-label="Stern proof actions">
        <button class="button button-primary" id="fiat-shamir" type="button">
          <i data-lucide="shield-check" aria-hidden="true"></i><span class="button-label">Derive Fiat-Shamir challenge</span>
        </button>
        <button class="button button-warning" id="run-cheater" type="button">
          <i data-lucide="triangle-alert" aria-hidden="true"></i><span class="button-label">Test a prover without the witness</span>
        </button>
      </div>
      <p class="scope-note">In a protocol run the prover answers one challenge per set of commitments. Here you can inspect the alternatives. Teaching round: <code>n = 12</code>, weight <code>3</code>. QApp reference: <code>n = 2,896</code>, weight <code>318</code>, repeated <code>219</code> times.</p>

      <section class="cheat-result" id="cheat-result" aria-labelledby="cheat-title">
        <div>
          <p class="eyebrow" id="cheat-title">Cut and choose</p>
          <p id="cheat-summary">Check all three challenges for this example transcript.</p>
        </div>
        <div class="branch-outcomes" id="branch-outcomes"></div>
        <div class="soundness-metric">
          <span>caught under a uniform challenge</span>
          <strong id="caught-probability">awaiting branch checks</strong>
          <small id="repeated-soundness">The full reference scheme repeats 219 rounds.</small>
        </div>
      </section>

      <section class="reference-console" aria-labelledby="ship-reference-title">
        <div class="console-heading">
          <div>
            <p class="eyebrow">Full reference path</p>
            <h3 id="ship-reference-title">Shipovnik sign / verify</h3>
          </div>
          <span class="runtime-chip">QApp C &rarr; WASM</span>
        </div>
        <p class="scope-note">This signer uses a published fixture key and fresh randomness. Anyone with the fixture can sign under the same key.</p>
        <p class="scope-note" data-negative-claim="shipovnik-security">Fireblocks reported practical signature forgery in both published Shipovnik reference implementations on September 28, 2026. A passing sample shows that this verifier accepts that sample. Use this exhibit to study the protocol. <a href="https://quantumalliance.foundation/registry/algorithms/shipovnik/" target="_blank" rel="noopener">Shipovnik security summary</a></p>
        <label for="ship-message">Message</label>
        <textarea id="ship-message" rows="3" maxlength="160">test test test</textarea>
        <div class="button-row">
          <button class="button button-primary" id="ship-sign" type="button" disabled><i data-lucide="file-signature" aria-hidden="true"></i><span class="button-label">Sign and verify</span></button>
          <button class="button button-danger" id="ship-tamper" type="button" disabled><i data-lucide="triangle-alert" aria-hidden="true"></i><span class="button-label">Change one signature byte</span></button>
        </div>
        <div class="status status-running" id="ship-result" role="status" aria-live="polite">
          <span class="status-mark">RUN</span><span><strong>Checking fixture</strong><small>The real verifier is loading in a worker.</small></span>
        </div>
        <div class="negative-claim" data-negative-claim="shipovnik-size">
          <strong>805,868 BYTES IN THE FIXTURE.</strong>
          <span>The fixture’s size illustrates the bandwidth cost of a Stern transcript. The API reserves up to 1,072,662 bytes.</span>
        </div>
      </section>
    </section>

    <section class="pane" id="panel-hypericum" role="tabpanel" aria-labelledby="tab-hypericum" hidden>
      <div class="pane-heading">
        <div>
          <p class="eyebrow">Stateless hash-based signature</p>
          <h2>Explore Hypericum’s hash slots</h2>
          <p class="pane-intro">Hash-based signatures authenticate one-time keys through Merkle trees. Hypericum builds on SPHINCS+ and SPHINCS+C. It uses GOST Streebog, compresses addresses and uses its own parameter sets. The four-leaf model isolates the tree hashing.</p>
        </div>
        <div class="kat-badge is-running" id="hyper-kat-badge" data-state="running" role="status" aria-live="polite">
          <span class="kat-mark">RUN</span><span>QApp KAT loading</span>
        </div>
      </div>

      <div class="hyper-layout">
        <section class="tree-lab" aria-labelledby="tree-title">
          <div class="section-label"><span>Executed slice</span> Streebog-256</div>
          <h3 id="tree-title">A four-leaf Merkle slice</h3>
          <label for="hyper-message">Message entering the teaching slice</label>
          <textarea id="hyper-message" rows="3" maxlength="160">National primitives, shared post-quantum structure</textarea>
          <div class="tree-canvas" id="tree-canvas" role="group" aria-label="Computed Streebog Merkle tree"></div>
          <div class="hash-inspector">
            <span class="hash-inspector-label" id="hash-node-label">Selected hash slot</span>
            <div class="code-pair">
              <div><span>input bytes</span><code id="hash-input" tabindex="0" role="region" aria-label="Selected hash input"></code></div>
              <div><span>Streebog-256</span><code id="hash-output" tabindex="0" role="region" aria-label="Selected hash output"></code></div>
            </div>
          </div>
          <p class="scope-note">The four leaves use labeled message hashes to illustrate tree wiring. The slice does not generate a FORS root or a WOTS+C key. The full <code>m_128_20</code> signer below runs QApp's 20-level, two-layer construction.</p>
        </section>

        <aside class="structure-map" aria-labelledby="structure-title">
          <p class="eyebrow">m_128_20 structure</p>
          <h3 id="structure-title">Where Streebog runs</h3>
          <ol class="flow-list" role="list">
            <li role="listitem"><span class="flow-node">message</span><span class="flow-hash">Streebog-512</span></li>
            <li role="listitem"><span class="flow-node">13 FORS+C trees, height 11</span><span class="flow-hash">Streebog-256</span></li>
            <li role="listitem"><span class="flow-node">WOTS+C chains, w = 16</span><span class="flow-hash">Streebog-256</span></li>
            <li role="listitem"><span class="flow-node">XMSS layer 0, height 10</span><span class="flow-hash">Streebog-256</span></li>
            <li role="listitem"><span class="flow-node">XMSS layer 1, height 10</span><span class="flow-hash">Streebog-256</span></li>
            <li role="listitem"><span class="flow-node">public root</span></li>
          </ol>
        </aside>
      </div>

      <section class="reference-console" aria-labelledby="hyper-reference-title">
        <div class="console-heading">
          <div>
            <p class="eyebrow">Full reference path</p>
            <h3 id="hyper-reference-title">Hypericum sign / verify</h3>
          </div>
          <span class="runtime-chip">m_128_20 &middot; QApp C &rarr; WASM</span>
        </div>
        <p class="performance-note"><strong>Portable reference build:</strong> Signing uses the published fixture key and fresh randomness. Anyone with the fixture can sign under the same key. Measured cold/warm fixture runs took 11&ndash;83 seconds; signing runs in a worker so the page remains usable.</p>
        <div class="button-row">
          <button class="button button-primary" id="hyper-sign" type="button" disabled><i data-lucide="file-signature" aria-hidden="true"></i><span class="button-label">Sign and verify this message</span></button>
          <button class="button button-danger" id="hyper-tamper" type="button" disabled><i data-lucide="triangle-alert" aria-hidden="true"></i><span class="button-label">Change one signature byte</span></button>
        </div>
        <div class="status status-running" id="hyper-result" role="status" aria-live="polite">
          <span class="status-mark">RUN</span><span><strong>Checking fixture</strong><small>The real verifier is loading in a worker.</small></span>
        </div>
        <div class="negative-claim" data-negative-claim="hash-reduction">
          <strong>WHAT VERIFICATION ESTABLISHES</strong>
          <span>Acceptance checks the signature against its message and public key. Security also depends on the hash, parameters and complete construction.</span>
        </div>
      </section>
    </section>

    <section class="pane" id="panel-mirror" role="tabpanel" aria-labelledby="tab-mirror" hidden>
      <div class="pane-heading">
        <div>
          <p class="eyebrow">Two categories, one comparison</p>
          <h2>The structures travel. The primitives change.</h2>
          <p class="pane-intro">Hypericum occupies the stateless hash-signature lane beside SLH-DSA. Shipovnik takes a different route: repeated zero-knowledge proofs of knowledge for a syndrome-decoding witness.</p>
        </div>
      </div>

      <div class="mirror-grid">
        <article class="mirror-item">
          <span class="mirror-label">Hash-based</span>
          <h3>Hypericum</h3>
          <p>FORS+C, WOTS+C, and a hypertree, with Streebog-256/512 in the hash roles.</p>
          <span class="mirror-peer">Nearest NIST mirror: SLH-DSA</span>
        </article>
        <article class="mirror-item">
          <span class="mirror-label">Code-based ZK</span>
          <h3>Shipovnik</h3>
          <p>Stern commitments, one of three challenges, repeated and made non-interactive with Fiat-Shamir.</p>
          <span class="mirror-peer">No code-based signature was selected in NIST's first PQC standards.</span>
        </article>
      </div>

      <section class="size-section" aria-labelledby="size-title">
        <div class="section-label"><span>Bytes on the wire</span> logarithmic scale from 1 KiB</div>
        <h3 id="size-title">Signature size changes the engineering</h3>
        <div class="size-chart" role="list" aria-label="Signature sizes in bytes">
          ${signatureSizes.map(({ label, bytes, bar }) => {
            const width = 100 * Math.log2(bytes / 1024) / Math.log2(shipovnikMaximum / 1024);
            return `<div class="size-row" role="listitem"><span>${label}</span><div class="bar-track" aria-hidden="true"><span class="bar bar-${bar}" style="--bar-size: ${width}%"></span></div><strong>${formatBytes(bytes)} B</strong></div>`;
          }).join('')}
        </div>
        <p class="chart-source">SLH-DSA-SHA2-128s size: FIPS 205. Hypericum and Shipovnik sizes: pinned QApp fixtures in this repository.</p>
      </section>

      <aside class="real-world" aria-labelledby="real-world-title">
        <div><p class="eyebrow">Real-world context</p><h3 id="real-world-title">TC26 and national primitives</h3></div>
        <p>Technical Committee 26 develops cryptography standards and supports Russia’s national standardization body. These two proposals combine post-quantum signature structures with GOST Streebog. QApp published the reference implementations under BSD-2-Clause terms.</p>
      </aside>

      <nav class="related-links" aria-label="Related Crypto Lab demos">
        <a href="https://systemslibrarian.github.io/crypto-lab-sphincs-ledger/" target="_blank" rel="noopener">SLH-DSA in Sphincs Ledger <i data-lucide="external-link" aria-hidden="true"></i></a>
        <a href="https://systemslibrarian.github.io/crypto-lab-world-hashes/" target="_blank" rel="noopener">Streebog in World Hashes <i data-lucide="external-link" aria-hidden="true"></i></a>
      </nav>

      <details class="sources">
        <summary>Sources and scope</summary>
        <ul>
          <li><a href="https://github.com/QAPP-tech/shipovnik_tc26" target="_blank" rel="noopener">QAPP-tech/shipovnik_tc26</a>, pinned at <code>a9139ef</code>.</li>
          <li><a href="https://github.com/QAPP-tech/hypericum_tc26" target="_blank" rel="noopener">QAPP-tech/hypericum_tc26</a>, pinned at <code>f3f2540</code>.</li>
          <li><a href="https://www.rfc-editor.org/rfc/rfc6986" target="_blank" rel="noopener">RFC 6986 / GOST R 34.11-2012</a> for Streebog.</li>
          <li><a href="https://tc26.ru/en/about/" target="_blank" rel="noopener">Technical Committee 26’s remit</a>.</li>
          <li><a href="https://doi.org/10.1007/s11416-024-00520-6" target="_blank" rel="noopener">Turchenko and Grebnev’s Hypericum paper</a>, with address compression and parameter evaluation.</li>
          <li>Stern, <cite>A New Identification Scheme Based on Syndrome Decoding</cite>, CRYPTO 1993.</li>
          <li><a href="./THIRD_PARTY_NOTICES.txt">BSD-2 attribution for the compiled reference code</a>.</li>
        </ul>
        <p>This is not production crypto. The signers and verifiers are compiled reference C; the reduced Stern round and four-leaf Merkle slice are inspectable teaching models. The page does not make a new hardness claim, implement Streebog internals, or claim superiority over NIST selections.</p>
      </details>
    </section>
  </div>
`;

createIcons({
  icons: {
    BadgeCheck,
    ExternalLink,
    FileSignature,
    Menu,
    Play,
    RefreshCw,
    ShieldCheck,
    TriangleAlert,
  },
});

const shipWorker = new ReferenceWorkerClient(
  new Worker(new URL('./shipovnik/worker.ts', import.meta.url), { type: 'module' }),
);
const hyperWorker = new ReferenceWorkerClient(
  new Worker(new URL('./hypericum/worker.ts', import.meta.url), { type: 'module' }),
);
const shipEvidence = new EvidenceBinding();
const hyperEvidence = new EvidenceBinding();
let hyperSignatureIsFixture = true;

function element<ElementType extends HTMLElement>(selector: string): ElementType {
  const found = document.querySelector<ElementType>(selector);
  if (!found) throw new Error(`Missing element: ${selector}`);
  return found;
}

function formatBytes(bytes: number): string {
  return new Intl.NumberFormat('en-US').format(bytes);
}

function shortHash(hash: string): string {
  return `${hash.slice(0, 12)}...${hash.slice(-8)}`;
}

function setStatus(selector: string, tone: Tone, title: string, detail: string): void {
  const status = element<HTMLElement>(selector);
  status.className = `status status-${tone}`;
  status.dataset.tone = tone;
  const mark = status.querySelector<HTMLElement>('.status-mark');
  const strong = status.querySelector<HTMLElement>('strong');
  const small = status.querySelector<HTMLElement>('small');
  if (mark) mark.textContent = tone === 'pass' ? 'PASS' : tone === 'fail' ? 'FAIL' : tone === 'alarm' ? 'CAUGHT' : tone === 'running' ? 'RUN' : 'WAIT';
  if (strong) strong.textContent = title;
  if (small) small.textContent = detail;
}

function setKat(selector: string, state: 'running' | 'pass' | 'fail', label: string): void {
  const badge = element<HTMLElement>(selector);
  badge.className = `kat-badge is-${state}`;
  badge.dataset.state = state;
  const mark = badge.querySelector<HTMLElement>('.kat-mark');
  const text = badge.querySelector<HTMLElement>('span:last-child');
  if (mark) mark.textContent = state === 'pass' ? 'PASS' : state === 'fail' ? 'FAIL' : 'RUN';
  if (text) text.textContent = label;
}

function setButtonBusy(button: HTMLButtonElement, busy: boolean, busyLabel: string): void {
  button.setAttribute('aria-disabled', String(busy));
  button.setAttribute('aria-busy', String(busy));
  const label = button.querySelector<HTMLElement>('.button-label');
  if (!label) return;
  if (busy) {
    button.dataset.idleLabel = label.textContent ?? '';
    label.textContent = busyLabel;
  } else if (button.dataset.idleLabel) {
    label.textContent = button.dataset.idleLabel;
    delete button.dataset.idleLabel;
  }
}

function setupTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const activate = (tab: HTMLButtonElement): void => {
    for (const candidate of tabs) {
      const active = candidate === tab;
      candidate.classList.toggle('is-active', active);
      candidate.setAttribute('aria-selected', String(active));
      candidate.tabIndex = active ? 0 : -1;
      const panel = element<HTMLElement>(`#${candidate.getAttribute('aria-controls') ?? ''}`);
      panel.hidden = !active;
    }
    tab.focus();
  };
  tabs.forEach((tab, index) => {
    // A click shows the tab's panel and brings the panel's top to just under the
    // sticky top bar (the panels' scroll-margin-top). Arrow keys leave the page
    // where it is, so the strip stays in view.
    tab.addEventListener('click', () => {
      activate(tab);
      element<HTMLElement>(`#${tab.getAttribute('aria-controls') ?? ''}`).scrollIntoView({ block: 'start' });
    });
    tab.addEventListener('keydown', (event) => {
      const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (offset !== 0) {
        event.preventDefault();
        activate(tabs[(index + offset + tabs.length) % tabs.length]);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        activate(event.key === 'Home' ? tabs[0] : tabs[tabs.length - 1]);
      }
    });
  });
}

const fixedMask: Bit[] = [1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1];
const fixedPermutation = [4, 9, 1, 7, 3, 11, 0, 8, 5, 2, 10, 6];
let sternTranscript: SternTranscript;
let fiatShamirBoundMessage: string | null = null;

function randomBitVector(length: number): Bit[] {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (value) => (value & 1) as Bit);
}

function renderCommitments(): void {
  const commitments = [
    ['C0', 'permutation + syndrome', sternTranscript.commitments.permutationAndSyndrome],
    ['C1', 'permuted mask', sternTranscript.commitments.permutedMask],
    ['C2', 'permuted masked secret', sternTranscript.commitments.permutedMaskedSecret],
  ];
  const grid = element<HTMLElement>('#commit-grid');
  grid.replaceChildren(...commitments.map(([name, label, digest]) => {
    const item = document.createElement('div');
    item.className = 'commitment';
    const title = document.createElement('strong');
    title.textContent = name;
    const description = document.createElement('span');
    description.textContent = label;
    const code = document.createElement('code');
    code.textContent = shortHash(digest);
    item.append(title, description, code);
    return item;
  }));
}

function newSternRound(): void {
  fiatShamirBoundMessage = null;
  sternTranscript = createSternTranscript(
    TEACHING_INSTANCE,
    TEACHING_SECRET,
    randomBitVector(TEACHING_SECRET.length),
    randomPermutation(TEACHING_SECRET.length),
  );
  renderCommitments();
  document.querySelectorAll<HTMLButtonElement>('[data-challenge]').forEach((button) => {
    button.setAttribute('aria-pressed', 'false');
  });
  element<HTMLElement>('#stern-response').textContent = 'The commitments are sealed. Choose one branch for the verifier to open.';
  setStatus('#stern-status', 'idle', 'No challenge checked', 'Choose a challenge to check two commitments.');
}

function inspectChallenge(
  challenge: SternChallenge,
  source: 'verifier' | 'fiat-shamir',
  boundMessage: string | null = null,
): void {
  fiatShamirBoundMessage = source === 'fiat-shamir' ? boundMessage : null;
  document.querySelectorAll<HTMLButtonElement>('[data-challenge]').forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.challenge) === challenge));
  });
  const opening = sternTranscript.openings[challenge];
  const accepted = verifySternOpening(TEACHING_INSTANCE, sternTranscript.commitments, opening);
  const descriptions = [
    'Opened the permutation and random mask; C0 and C1 recompute.',
    'Opened the permutation and masked secret; the public syndrome repairs C0 and C2 recomputes.',
    'Opened both permuted vectors; C1 and C2 recompute and the secret keeps weight 3.',
  ];
  element<HTMLElement>('#stern-response').textContent = `${source === 'fiat-shamir' ? 'Streebog selected' : 'Verifier selected'} branch ${challenge}. ${descriptions[challenge]}`;
  setStatus(
    '#stern-status',
    accepted ? 'pass' : 'fail',
    accepted ? `Challenge ${challenge} accepted` : `Challenge ${challenge} rejected`,
    accepted ? 'Two commitments opened consistently; one remains hidden.' : 'The opened values do not match the sealed commitments.',
  );
}

function runCheatingProver(): void {
  const fakeSecret: Bit[] = [1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
  const transcript = createSternTranscript(
    TEACHING_INSTANCE,
    fakeSecret,
    fixedMask,
    fixedPermutation,
  );
  const outcomes = ([0, 1, 2] as SternChallenge[]).map((challenge) => ({
    challenge,
    accepted: verifySternOpening(TEACHING_INSTANCE, transcript.commitments, transcript.openings[challenge]),
  }));
  const passed = outcomes.filter((outcome) => outcome.accepted).length;
  const caughtPerRound = (outcomes.length - passed) / outcomes.length;
  const repeatedEscape = (passed / outcomes.length) ** 219;
  const list = element<HTMLElement>('#branch-outcomes');
  list.setAttribute('role', 'list');
  list.setAttribute('aria-label', 'Cheating prover outcomes');
  list.replaceChildren(...outcomes.map((outcome) => {
    const item = document.createElement('div');
    item.className = `branch-outcome ${outcome.accepted ? 'is-pass' : 'is-caught'}`;
    item.setAttribute('role', 'listitem');
    item.textContent = `Branch ${outcome.challenge}: ${outcome.accepted ? 'opens' : 'caught'}`;
    return item;
  }));
  element<HTMLElement>('#cheat-summary').textContent = `This transcript has the right weight but the wrong public syndrome. It can answer ${passed} of ${outcomes.length} challenges.`;
  element<HTMLElement>('#caught-probability').textContent = `${outcomes.length - passed}/${outcomes.length} = ${(caughtPerRound * 100).toFixed(1)}%`;
  element<HTMLElement>('#repeated-soundness').textContent = `Teaching model only. If each of 219 independent uniform challenges has two answerable branches, the chance of passing all rounds is ${repeatedEscape.toExponential(2)}.`;
  element<HTMLElement>('#cheat-result').classList.add('has-result');
}

function setupStern(): void {
  newSternRound();
  element<HTMLButtonElement>('#new-round').addEventListener('click', newSternRound);
  document.querySelectorAll<HTMLButtonElement>('[data-challenge]').forEach((button) => {
    button.addEventListener('click', () => inspectChallenge(Number(button.dataset.challenge) as SternChallenge, 'verifier'));
  });
  element<HTMLButtonElement>('#fiat-shamir').addEventListener('click', () => {
    const message = element<HTMLTextAreaElement>('#ship-message').value;
    inspectChallenge(
      deriveFiatShamirChallenge(message, sternTranscript.commitments),
      'fiat-shamir',
      message,
    );
  });
  element<HTMLButtonElement>('#run-cheater').addEventListener('click', runCheatingProver);
}

function renderTree(message: string): void {
  const tree = buildTeachingHypertree(message);
  const canvas = element<HTMLElement>('#tree-canvas');
  const rows: HypertreeNode[][] = [[tree.root], tree.parents, tree.leaves];
  const selectNode = (node: HypertreeNode, button: HTMLButtonElement): void => {
    canvas.querySelectorAll<HTMLButtonElement>('.tree-node').forEach((candidate) => candidate.setAttribute('aria-pressed', 'false'));
    button.setAttribute('aria-pressed', 'true');
    element<HTMLElement>('#hash-node-label').textContent = `${node.label} input and digest`;
    element<HTMLElement>('#hash-input').textContent = node.inputHex;
    element<HTMLElement>('#hash-output').textContent = node.digestHex;
  };
  const fragments = rows.map((nodes, rowIndex) => {
    const row = document.createElement('div');
    row.className = `tree-row tree-row-${rowIndex}`;
    for (const node of nodes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tree-node';
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = `<span>${node.label}</span><code>${shortHash(node.digestHex)}</code><small>Streebog-256</small>`;
      button.addEventListener('click', () => selectNode(node, button));
      row.append(button);
    }
    return row;
  });
  canvas.replaceChildren(...fragments);
  const rootButton = canvas.querySelector<HTMLButtonElement>('.tree-node');
  if (rootButton) selectNode(tree.root, rootButton);
}

function setupTree(): void {
  const input = element<HTMLTextAreaElement>('#hyper-message');
  let renderTimer = 0;
  renderTree(input.value);
  input.addEventListener('input', () => {
    window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(() => renderTree(input.value), 120);
  });
}

async function initializeShipovnik(): Promise<void> {
  const input = element<HTMLTextAreaElement>('#ship-message');
  const token = shipEvidence.begin(input.value);
  try {
    const result = await shipWorker.request<ReferenceResult>({ action: 'kat' });
    if (!result.passed || !result.verified || !result.signatureHash || !result.signatureBytes) {
      throw new Error('Fixture digest or verifier result did not match');
    }
    setKat('#ship-kat-badge', 'pass', 'QApp KAT matches');
    element<HTMLButtonElement>('#ship-sign').disabled = false;
    if (!shipEvidence.accept(token, input.value)) return;
    setStatus('#ship-result', 'pass', 'Fixture signature accepted', `${formatBytes(result.signatureBytes)} bytes, SHA-256 ${shortHash(result.signatureHash)}.`);
    element<HTMLButtonElement>('#ship-tamper').disabled = false;
  } catch (error) {
    setKat('#ship-kat-badge', 'fail', 'QApp KAT failed');
    if (!shipEvidence.isCurrent(token, input.value)) return;
    setStatus('#ship-result', 'fail', 'Reference path unavailable', error instanceof Error ? error.message : String(error));
  }
}

async function initializeHypericum(): Promise<void> {
  const input = element<HTMLTextAreaElement>('#hyper-message');
  const token = hyperEvidence.begin(input.value);
  try {
    const result = await hyperWorker.request<ReferenceResult>({ action: 'kat' });
    if (!result.passed || !result.verified || !result.signatureHash || !result.signatureBytes) {
      throw new Error('Fixture digest or verifier result did not match');
    }
    setKat('#hyper-kat-badge', 'pass', 'QApp fixture verified');
    element<HTMLButtonElement>('#hyper-sign').disabled = false;
    if (!hyperEvidence.isCurrent(token, input.value)) return;
    setStatus('#hyper-result', 'idle', 'Current message unsigned',
      `QApp’s verified fixture signs “${HYPERICUM_KAT.message}” followed by 0x00. Change a byte to test the fixture, or sign the editor’s UTF-8 bytes to test your message.`);
    element<HTMLButtonElement>('#hyper-tamper').disabled = false;
  } catch (error) {
    setKat('#hyper-kat-badge', 'fail', 'QApp KAT failed');
    if (!hyperEvidence.isCurrent(token, input.value)) return;
    setStatus('#hyper-result', 'fail', 'Reference path unavailable', error instanceof Error ? error.message : String(error));
  }
}

function setupReferenceControls(): void {
  const shipInput = element<HTMLTextAreaElement>('#ship-message');
  const shipSign = element<HTMLButtonElement>('#ship-sign');
  const shipTamper = element<HTMLButtonElement>('#ship-tamper');
  shipInput.addEventListener('input', () => {
    if (fiatShamirBoundMessage !== null && shipInput.value !== fiatShamirBoundMessage) {
      fiatShamirBoundMessage = null;
      document.querySelectorAll<HTMLButtonElement>('[data-challenge]').forEach((button) => {
        button.setAttribute('aria-pressed', 'false');
      });
      element<HTMLElement>('#stern-response').textContent = 'The message changed. Derive a new Fiat-Shamir challenge from the current message and commitments.';
      setStatus('#stern-status', 'idle', 'Previous Fiat-Shamir verdict retired', 'The displayed challenge was bound to a different message.');
    }
    if (shipEvidence.invalidateIfChanged(shipInput.value)) {
      shipTamper.disabled = true;
      setStatus('#ship-result', 'idle', 'Previous verdict retired', 'Sign the current message before testing its signature.');
    }
  });
  shipSign.addEventListener('click', async () => {
    if (shipSign.getAttribute('aria-busy') === 'true') return;
    const message = shipInput.value;
    const token = shipEvidence.begin(message);
    setButtonBusy(shipSign, true, 'Signing...');
    shipTamper.disabled = true;
    setStatus('#ship-result', 'running', 'Signing with QApp WASM', 'Generating 219 commitment rounds and checking the result.');
    try {
      const result = await shipWorker.request<ReferenceResult>({ action: 'sign', message });
      if (!shipEvidence.accept(token, shipInput.value)) return;
      if (!result.verified || !result.signatureHash || !result.signatureBytes) throw new Error('The generated signature did not verify');
      setStatus('#ship-result', 'pass', 'Signature accepted', `${formatBytes(result.signatureBytes)} bytes, SHA-256 ${shortHash(result.signatureHash)}.`);
      shipTamper.disabled = false;
    } catch (error) {
      if (!shipEvidence.isCurrent(token, shipInput.value)) return;
      setStatus('#ship-result', 'fail', 'Signing failed', error instanceof Error ? error.message : String(error));
    } finally {
      setButtonBusy(shipSign, false, 'Signing...');
    }
  });
  shipTamper.addEventListener('click', async () => {
    const message = shipInput.value;
    const token = shipEvidence.begin(message);
    shipSign.disabled = true;
    shipTamper.disabled = true;
    setStatus('#ship-result', 'running', 'Verifying changed signature', 'Byte 42,048 has been flipped inside the response section.');
    try {
      const result = await shipWorker.request<ReferenceResult>({ action: 'tamper' });
      if (!shipEvidence.isCurrent(token, shipInput.value)) return;
      if (typeof result.accepted !== 'boolean' || typeof result.changedByte !== 'number' || !Number.isInteger(result.changedByte) || result.changedByte < 0) {
        throw new Error('The verifier returned no complete result for the changed byte.');
      }
      setStatus(
        '#ship-result',
        'fail',
        result.accepted ? 'Unsafe acceptance' : 'Changed signature rejected',
        result.accepted ? 'The verifier accepted modified bytes.' : `The real verifier rejected the change at byte ${formatBytes(result.changedByte)}.`,
      );
    } catch (error) {
      if (!shipEvidence.isCurrent(token, shipInput.value)) return;
      setStatus('#ship-result', 'fail', 'Verification failed closed', error instanceof Error ? error.message : String(error));
    } finally {
      shipSign.disabled = false;
    }
  });

  const hyperInput = element<HTMLTextAreaElement>('#hyper-message');
  const hyperSign = element<HTMLButtonElement>('#hyper-sign');
  const hyperTamper = element<HTMLButtonElement>('#hyper-tamper');
  hyperInput.addEventListener('input', () => {
    if (hyperEvidence.invalidateIfChanged(hyperInput.value)) {
      hyperTamper.disabled = true;
      setStatus('#hyper-result', 'idle', 'Previous verdict retired', 'Sign the current message before testing its signature.');
    }
  });
  hyperSign.addEventListener('click', async () => {
    if (hyperSign.getAttribute('aria-busy') === 'true') return;
    const message = hyperInput.value;
    const token = hyperEvidence.begin(message);
    setButtonBusy(hyperSign, true, 'Signing in worker...');
    hyperTamper.disabled = true;
    setStatus('#hyper-result', 'running', 'Signing with QApp WASM', 'Portable Streebog tree traversal is running off the main thread.');
    try {
      const result = await hyperWorker.request<ReferenceResult>({ action: 'sign', message });
      if (!hyperEvidence.isCurrent(token, hyperInput.value)) return;
      if (!result.verified || !result.signatureHash || !result.signatureBytes) throw new Error('The generated signature did not verify');
      hyperEvidence.accept(token, hyperInput.value);
      hyperSignatureIsFixture = false;
      setStatus('#hyper-result', 'pass', 'Signature accepted', `${formatBytes(result.signatureBytes)} bytes, SHA-256 ${shortHash(result.signatureHash)}.`);
      hyperTamper.disabled = false;
    } catch (error) {
      if (!hyperEvidence.isCurrent(token, hyperInput.value)) return;
      setStatus('#hyper-result', 'fail', 'Signing failed', error instanceof Error ? error.message : String(error));
    } finally {
      setButtonBusy(hyperSign, false, 'Signing in worker...');
    }
  });
  hyperTamper.addEventListener('click', async () => {
    const message = hyperInput.value;
    const token = hyperEvidence.begin(message);
    hyperSign.disabled = true;
    hyperTamper.disabled = true;
    setStatus('#hyper-result', 'running', 'Verifying changed signature', 'Byte 48 has been flipped inside the signature.');
    try {
      const result = await hyperWorker.request<ReferenceResult>({ action: 'tamper' });
      if (!hyperEvidence.isCurrent(token, hyperInput.value)) return;
      if (typeof result.accepted !== 'boolean' || typeof result.changedByte !== 'number' || !Number.isInteger(result.changedByte) || result.changedByte < 0) {
        throw new Error('The verifier returned no complete result for the changed byte.');
      }
      setStatus(
        '#hyper-result',
        'fail',
        result.accepted ? 'Unsafe acceptance' : 'Changed signature rejected',
        result.accepted ? 'The verifier accepted modified bytes.' : `The verifier rejected the change at byte ${result.changedByte} of the ${hyperSignatureIsFixture ? "published fixture signature" : "signature for your message"}.`,
      );
    } catch (error) {
      if (!hyperEvidence.isCurrent(token, hyperInput.value)) return;
      setStatus('#hyper-result', 'fail', 'Verification failed closed', error instanceof Error ? error.message : String(error));
    } finally {
      hyperSign.disabled = false;
    }
  });
}

setupTabs();
setupStern();
setupTree();
setupReferenceControls();
void initializeShipovnik();
void initializeHypericum();
