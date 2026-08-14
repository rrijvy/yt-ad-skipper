# Phase 5: First Store Publish and GitHub Release - Research

**Researched:** 2026-08-14
**Domain:** Chrome Web Store (CWS) submission mechanics, privacy-policy hosting, store listing assets, GitHub Releases distribution — not a code-library domain
**Confidence:** MEDIUM-HIGH (HIGH on CWS policy text — read directly from developer.chrome.com; LOW on undocumented Chrome UI behaviour flagged explicitly below)

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DIST-01 | The extension is published as a Chrome Web Store listing | CWS submission flow, review turnaround, and the "rejected update leaves live listing untouched" mechanic — see Architecture Patterns and Common Pitfalls |
| DIST-04 | The listing description states a single purpose matching what the extension does | Single Purpose policy text (verbatim quote below) + concrete gap found: `manifest.config.ts` currently has **no `description` field at all** — see Runtime/Build Gap below |
| DIST-05 | A privacy disclosure states that no user data is collected or transmitted | Limited Use policy + Disclosure Requirements quoted verbatim; GitHub Pages hosting pattern; privacy-policy content template provided |
| DIST-06 | A GitHub release provides an installable zip and Load-unpacked instructions | GitHub Releases mechanics (`gh release create`), existing `release/yt-ad-skipper-<version>.zip` build artifact confirmed in repo, install-instruction template provided |
</phase_requirements>

## Summary

This phase has almost no library or framework surface — it is a compliance-and-docs phase, not a code phase. The engineering work is: (1) add a `description` field to the manifest (currently **absent** — verified by reading `src/manifest.config.ts` directly), (2) write and host a one-sentence purpose statement that appears identically in four places, (3) write and publicly host a privacy-policy page whose claim of "no data collected" is backed by the zero-network-request bundle scan already built in Phase 1, (4) prepare CWS store-listing assets (icon, screenshot, small promo tile) at the required pixel dimensions, (5) submit through the CWS Developer Dashboard, and (6) cut a GitHub release attaching the exact same zip the store receives, with Load-unpacked instructions.

Two concrete, previously-unverified risks surfaced by reading the actual repo (not just the roadmap): the shipped `icons/icon128.png` is a **red circle with a white play/skip glyph** — a strong visual echo of YouTube's own red/white play-button branding, which directly conflicts with the roadmap's own stated constraint ("no YouTube wordmark, logo, or red-play-button motif"). This needs a design decision before submission, not just a policy checkbox. Second, the repository has **no git remote configured** — GitHub Pages (for the privacy policy) and GitHub Releases both require the repo to be pushed to GitHub first, which is an unstated prerequisite task.

On the roadmap's explicitly-flagged open questions: the 2026-08-01 Limited Use enforcement is confirmed live and **not phased** — Google's own blog post says extensions found non-compliant after that date "may face enforcement action," with no stated grace period, so compliance is not optional-for-now. The `declarativeNetRequest` permission **does** show an install-time warning ("Block content on any page") — this is unavoidable and should be listed on the permission-justification page, not hidden from it. The load-unpacked auto-disable/nag question remains **genuinely unverified**: no official Chrome doc confirms current (Chrome 152-era) behaviour for extensions loaded via explicit Developer-Mode "Load unpacked" (as opposed to silent registry/policy sideloading, which Google's support docs do describe). This is marked LOW confidence below and should be a manual verification checkpoint, not an assumption baked into the README.

**Primary recommendation:** Treat this phase as a documentation-and-configuration phase gated by a build-time consistency check (extend `scripts/verify-dist.mjs`-style assertions to the single-purpose sentence), not a phase that needs new dependencies. Fix the manifest `description` gap and the icon-branding conflict before writing any listing copy, since both block DIST-04 at the source.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Single-purpose description consistency (manifest / listing / README / privacy policy) | Build pipeline (Node script, extends `scripts/verify-dist.mjs` pattern) | — | The four surfaces live in different places (manifest.json, CWS dashboard, README.md, a hosted HTML page); only a build-time string-equality check can prevent drift between the three that live in the repo. The CWS listing copy itself is pasted by a human into the dashboard and cannot be asserted by CI — it is the one surface that stays a manual-verification checklist item |
| Privacy policy hosting | CDN/Static (GitHub Pages) | — | A static, no-JS HTML page is sufficient for a "we collect nothing" disclosure; GitHub Pages is free, HTTPS-by-default, and the repo already lives on GitHub. No server/API tier needed |
| Store listing assets (icon, screenshots, promo tile) | Build artifact (repo `icons/` + a new `store-assets/` or similar) | CWS Dashboard (upload target) | Assets are static files committed to the repo and uploaded once through the dashboard; no runtime component |
| CWS submission and review | External platform (Chrome Web Store Developer Dashboard) | — | Entirely outside the codebase; a manual, human-in-the-loop action gated by the build already producing a compliant `dist/store` zip |
| GitHub release + Load-unpacked distribution | External platform (GitHub Releases) | Build pipeline (produces the zip asset) | The artifact (`release/yt-ad-skipper-<version>.zip`) is already produced by the existing `npm run build` pipeline (Phase 1); this phase only adds the `gh release create` step and README instructions, no new build logic |
| Zero-data-collection guarantee | Build pipeline (`scripts/scan-network.mjs`, already exists) | Privacy policy content (CDN/Static) | The technical guarantee (no `fetch`/XHR/`sendBeacon`/WebSocket in the bundle) was already built in Phase 1; this phase's job is to state that guarantee in prose at a public URL, not to build new enforcement |

## Standard Stack

### Core

No new runtime or build libraries are required for this phase. The existing Phase 1 stack (CRXJS 2.7.1, Vite 8.2.1, `vite-plugin-zip-pack`) already produces `release/yt-ad-skipper-<version>.zip` — confirmed present in the repo at `D:\codebase\yt-ad-skipper\release\yt-ad-skipper-0.1.0.zip` [VERIFIED: repo filesystem listing, this session].

| Tool | Version | Purpose | Why Standard |
|------|---------|---------|--------------|
| `gh` CLI | `2.93.0` (already installed) | Create the GitHub release and attach the zip asset | Official GitHub CLI; scriptable, avoids the web UI, matches the project's existing terminal-first workflow. [VERIFIED: `gh --version` run this session] |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Plain static HTML (no framework) | — | Privacy policy page | A one-page, no-data-collection disclosure needs no JS, no build step, no framework. Matches the project's zero-outbound-network-request posture — even the privacy policy page itself should not load external assets |
| GitHub Pages (`docs/` folder or `gh-pages` branch) | — | Free HTTPS hosting for the privacy policy | Free, HTTPS by default (satisfies the "must be served over HTTPS" requirement), the repo is already on GitHub, no separate hosting account needed |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| GitHub Pages for privacy policy | A privacy-policy generator SaaS (TermsFeed, PrivacyPolicies.com, etc.) | Faster to produce boilerplate text, but this extension's actual claim ("we collect literally nothing") is simpler than what generators are built for, and a generated policy risks including irrelevant GDPR/CCPA clauses about data this extension never touches — a bespoke two-paragraph page is more honest and more reviewable |
| `gh` CLI for releases | GitHub Actions workflow auto-publishing on tag push | CI automation is the STACK.md-documented "optional, defer until needed" path (`chrome-webstore-upload-cli`); for a first, one-time manual publish, a local `gh release create` command is simpler and avoids storing CWS API credentials in CI before the extension even has a store listing |

**Installation:** None required — `gh` CLI is already present and authenticated in this environment [VERIFIED: `gh auth status` run this session, logged in as `rrijvy`].

**Version verification:** No new npm packages are introduced by this phase. `gh --version` was run directly (`gh version 2.93.0 (2026-05-27)`) [VERIFIED: command run this session].

## Package Legitimacy Audit

**Not applicable — this phase installs no new packages.** All deliverables (manifest description field, privacy policy HTML, store listing assets, GitHub release) are configuration, content, and CLI operations using tools already present in the toolchain (`vite-plugin-zip-pack` from Phase 1, `gh` CLI from the host environment).

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
                    ┌─────────────────────────────────────┐
                    │   npm run build (Phase 1, existing)  │
                    │  → dist/store/  → release/*.zip      │
                    └───────────────┬───────────────────────┘
                                    │
                    ┌───────────────┴───────────────────────┐
                    │  scripts/verify-dist.mjs (extend here) │
                    │  + new: single-purpose sentence check  │
                    │    (manifest.description ==            │
                    │     README.md purpose line ==           │
                    │     privacy-policy purpose line)        │
                    └───────────────┬───────────────────────┘
                                    │  gate passes
                 ┌──────────────────┼──────────────────────┐
                 │                  │                      │
                 ▼                  ▼                      ▼
   ┌─────────────────────┐ ┌──────────────────┐  ┌──────────────────────┐
   │ CWS Developer        │ │ GitHub Pages      │  │ GitHub Releases       │
   │ Dashboard (manual,   │ │ (docs/privacy.html│  │ (gh release create    │
   │ human-in-the-loop):  │ │ or gh-pages branch│  │  --title vX.Y.Z       │
   │ - upload dist/store  │ │ , static, no JS)   │  │  release/*.zip)       │
   │   zip                │ │                    │  │                       │
   │ - paste description  │ │ States: "collects  │  │ Release notes include │
   │   (same sentence)     │ │ no data" + links   │  │ Load-unpacked steps + │
   │ - paste privacy URL  │ │ back to bundle-scan│  │ link to zip asset      │
   │ - upload icon/        │ │ guarantee          │  │                       │
   │   screenshot/promo    │ └──────────────────┘  └──────────────────────┘
   │ - write permission    │
   │   justifications       │        ▲
   │   (1 sentence each)    │        │ same URL
   └──────────┬─────────────┘        │
              │ submit                │
              ▼                       │
   ┌─────────────────────────┐        │
   │ Automated CWS scan       │        │
   │ (malware/obfuscation/    │        │
   │  remote-code — zero-     │        │
   │  tolerance triggers)      │────────┘
   └──────────┬───────────────┘
              │ pass
              ▼
   ┌─────────────────────────┐
   │ Human CWS review          │
   │ (days, up to a few weeks) │
   └──────────┬───────────────┘
              │
      ┌───────┴────────┐
      ▼                ▼
  Approved          Rejected
  → listing live    → live listing (if any) UNCHANGED
                        → fix, resubmit — free retry loop
```

A reader following the arrows: build produces the zip → a consistency gate checks the four copies of the purpose sentence agree → three independent, parallel publish targets (CWS dashboard, GitHub Pages, GitHub Releases) all read from the same build output and the same sentence → CWS additionally runs an automated scan then human review → on rejection nothing already live is touched, which is what makes resubmission free.

### Recommended Project Structure

```
.
├── src/manifest.config.ts     # ADD: description field (currently missing — see gap below)
├── icons/                     # REVIEW: icon128/48/16.png — current icon is red circle +
│                               #   white play/skip glyph, conflicts with "no red-play-button
│                               #   motif" constraint; needs a design decision before submission
├── docs/                      # NEW: GitHub Pages source (or use a `gh-pages` branch)
│   └── privacy.html           # NEW: static, no-JS privacy disclosure page
├── store-assets/               # NEW: CWS-only assets not shipped in the extension bundle
│   ├── screenshot-1280x800.png
│   └── promo-small-440x280.png
├── scripts/
│   └── verify-dist.mjs        # EXTEND: assert manifest.description matches README purpose
│                               #   line and (optionally) the checked-in privacy.html copy
├── tests/build/
│   └── verify-dist.test.ts    # EXTEND: cover the new description-consistency assertion
└── README.md                  # UPDATE: replace "reference prototype" install section with
                                #   the real Load-unpacked instructions + link to the release
```

### Pattern 1: Single-purpose sentence as a build-time invariant, not a copy-paste convention

**What:** Add `description` to `manifest.config.ts`, then extend `scripts/verify-dist.mjs` (the existing Phase 1 gate) to assert that `dist/store/manifest.json`'s `description` field is character-identical to a line extracted from `README.md` (e.g., a line tagged with an HTML comment marker like `<!-- PURPOSE_SENTENCE -->`).

**When to use:** Any time a single fact must appear verbatim in more than one artifact produced by the same build. This project already has this pattern for permissions (`EXPECTED_PERMISSIONS` in `verify-dist.mjs`) and for the zero-`key`-in-store-build invariant — extending it to the purpose sentence is consistent with the codebase's existing convention.

**Example (extends the real file read this session):**
```js
// scripts/verify-dist.mjs — extend the existing verify() function
// Source: this project's own D:\codebase\yt-ad-skipper\scripts\verify-dist.mjs, read 2026-08-14
export function verify(distDir, { expectKey }) {
  const manifestPath = join(distDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const errors = [];
  // ... existing key/permissions/host_permissions/rule_resources checks ...

  // NEW: single-purpose sentence consistency (DIST-04)
  if (!manifest.description) {
    errors.push(`${distDir}: manifest.description is missing`);
  }
  return errors;
}
```

The CWS listing description field itself (pasted into the dashboard) cannot be asserted by this script — it is outside the repo. That comparison stays a manual pre-submission checklist item; automate everything that lives in git, checklist everything that does not.

### Pattern 2: Privacy policy as a static page that restates a build-enforced guarantee

**What:** The privacy policy's core claim ("this extension collects no data") should not be an unverifiable assertion — it should reference the fact that it is enforced by `scripts/scan-network.mjs` (built in Phase 1), which fails the build if the bundle contains any `fetch`/XHR/`sendBeacon`/WebSocket call.

**When to use:** Whenever a privacy claim can be backed by an automated invariant already in the codebase, state that connection explicitly. It is both more honest and more defensible at CWS review than a templated boilerplate policy.

**Example:**
```html
<!-- docs/privacy.html -- Source: pattern derived from CWS disclosure-requirements
     (developer.chrome.com/docs/webstore/program-policies/disclosure-requirements,
     fetched 2026-08-14) plus this project's own scan-network.mjs invariant -->
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>YT Ad Skipper — Privacy Policy</title></head>
<body>
  <h1>Privacy Policy — YT Ad Skipper</h1>
  <p><!-- PURPOSE_SENTENCE --> [one-sentence purpose, identical to manifest/README] </p>
  <p>This extension collects, stores, and transmits no user data of any kind. It makes
     no network requests of its own — every build is checked by an automated scan that
     fails if the shipped code contains a <code>fetch</code>, <code>XMLHttpRequest</code>,
     <code>sendBeacon</code>, or <code>WebSocket</code> call.</p>
  <p>Settings you choose (on/off toggles) are stored only in your browser's local
     extension storage and never leave your device.</p>
  <p>Last updated: [date]. Contact: [GitHub repo issues URL].</p>
</body>
</html>
```

### Anti-Patterns to Avoid

- **Pasting the purpose sentence into the CWS dashboard from memory instead of copy-pasting from the single source of truth.** This is exactly how the four copies drift, which is the DIST-04 failure mode by name.
- **Using a privacy-policy generator that includes boilerplate about cookies, analytics, or third-party data sharing this extension does not do.** A reviewer (or the automated scanner) cross-references the privacy fields against the described practices; an over-broad templated policy that mentions data collection the extension does not perform can itself read as a disclosure mismatch. [CITED: developer.chrome.com/docs/webstore — "if the information listed in your privacy fields contradicts... the behavior of your extension, your extension may be removed"]
- **Shipping the current `icons/icon128.png` unchanged.** [VERIFIED: `icons/icon128.png` read directly this session] It is a red circle with a white play/skip triangle — visually adjacent to YouTube's own red/white play-button branding. The roadmap's own Phase 5 notes state "Name and icon carry no YouTube wordmark, logo, or red-play-button motif." This is a direct conflict that must be resolved (new icon) before submission, not deferred.
- **Building the store zip from `dist/local` instead of `dist/store`.** The `local` build carries the `key` field (needed for a stable extension ID during development/testing); `scripts/verify-dist.mjs` already rejects a `key` field in `dist/store` [VERIFIED: `scripts/verify-dist.mjs:15`, quoted: `if (!expectKey && hasKey) errors.push(...'key' field present in store build — CWS rejects this on first upload...)`], so this mistake is already caught by the existing gate — just don't bypass it.
- **A `.crx` as the GitHub release artifact.** Already ruled out by project research (STACK.md §7c, cross-referenced): Chrome blocks off-store CRX installs on Windows since Chrome 33 and macOS since Chrome 44. Ship the same `release/yt-ad-skipper-<version>.zip` the store receives.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|--------------|-----|
| Verifying the zip is well-formed for CWS (root contains `manifest.json`, not a wrapping folder) | A custom zip-structure validator | The existing `vite-plugin-zip-pack` output — already zips the **contents** of `dist/store`, not a folder containing it (confirmed by the `outFileName`/`outDir` config read this session) | CWS rejects an archive whose root does not contain `manifest.json`; the existing tool already gets this right, don't add a second zip step that could regress it |
| Automated CWS upload | A custom Puppeteer/Playwright script driving the developer dashboard UI | Manual upload for the first submission; `chrome-webstore-upload-cli@4.0.1` only if/when CI automation is later justified (per STACK.md, explicitly deferred — requires a client ID/secret/refresh token you cannot obtain before an extension ID exists) | The dashboard UI changes without notice and scraping it is brittle; this is a one-time manual action for the first listing |
| GitHub release automation | A custom shell script re-implementing `gh release create` | `gh release create <tag> release/*.zip --title ... --notes-file ...` | `gh` is the maintained official client, already installed and authenticated in this environment |
| Privacy-policy legal boilerplate | Hand-written GDPR/CCPA clauses | A short, honest, factual page (this extension's actual claim is simpler than what most generators produce) — see Pattern 2 above | Over-broad boilerplate that describes data-handling practices the extension doesn't do is itself a disclosure-mismatch risk at review |

**Key insight:** Nothing in this phase needs a new dependency. The two places people are tempted to reach for a tool (zip packaging, CWS upload) are either already solved (Phase 1's zip plugin) or explicitly not worth automating yet (CWS upload, until a listing and API credentials exist).

## Common Pitfalls

### Pitfall 1: The `description` field does not exist in the manifest today
**What goes wrong:** DIST-04 requires the same purpose sentence to appear in "the manifest description, the store listing, the README and the privacy policy." `src/manifest.config.ts` currently declares `manifest_version`, `name`, `version`, `permissions`, `host_permissions`, `background`, `content_scripts`, and `action` — **no `description` key** [VERIFIED: `src/manifest.config.ts:9-33`, full manifest object read this session, no `description` property present].
**Why it happens:** The manifest was scaffolded in Phase 1 for build/permission plumbing, before any listing copy existed.
**How to avoid:** Add `description: '<one sentence>'` to the returned object in `manifest.config.ts`, and make it the canonical source the consistency check (Pattern 1) reads from.
**Warning signs:** `dist/store/manifest.json` has no `"description"` key — grep for it before writing listing copy.

### Pitfall 2: Icon branding conflicts with the roadmap's own stated constraint
**What goes wrong:** `icons/icon128.png` [VERIFIED: image read directly this session] is a solid red circle containing a white "skip/next" triangle-and-bar glyph — a strong visual echo of YouTube's red/white play-button mark. CWS's Single Purpose / impersonation policy prohibits representing a product as "authorized by, endorsed by, or produced by another company" [CITED: developer.chrome.com/docs/webstore/program-policies/policies], and even short of a policy violation, this is exactly the "renaming/rebranding a live listing is friction" risk the roadmap itself calls out.
**Why it happens:** The icon was inherited from the plain-JS prototype (`icons/` predates the TypeScript rewrite per the README's "reference prototype" framing) and nobody has revisited it since.
**How to avoid:** Design a new icon before store-asset prep. It does not need to avoid the general concept of "a play/media icon" — it needs to avoid YouTube's specific red circle + white triangle color/shape combination.
**Warning signs:** Any icon reviewer or teammate's first reaction is "that looks like YouTube's logo."

### Pitfall 3: Treating the 2026-08-01 Limited Use enforcement as advisory
**What goes wrong:** Assuming there's a grace period or soft rollout, and shipping a privacy disclosure that technically satisfies the pre-2026 rules.
**Why it happens:** The roadmap's own research flag notes this enforcement was brand-new (12 days old) at roadmap-authoring time with no case reports, which reads as "wait and see."
**How to avoid:** Google's own blog post states enforcement "will begin on August 1, 2026" with no stated transition window, and that non-compliant extensions found after that date "may face enforcement action" [CITED: developer.chrome.com/blog/cws-policy-updates-2026, fetched 2026-08-14]. Since the research date (2026-08-14) is already past that enforcement date, treat the strict rules as live now, not upcoming. This project's "collects nothing" posture is the easy case, but still requires the in-product disclosure the policy asks for (see next pitfall).
**Warning signs:** A privacy policy that only exists on the CWS listing page and nowhere in the extension's own UI.

### Pitfall 4: Disclosure only in the CWS listing, not "in the Product's user interface"
**What goes wrong:** The Limited Use policy's required affirmative disclosure must appear "in the Product's user interface," not only in the Chrome Web Store description or inline install page — those don't satisfy the requirement on their own [CITED: developer.chrome.com/docs/webstore/program-policies/limited-use, quoted: "prominent disclosure and consent must occur within the Product's user interface"]. For an extension with **no data collection**, this is lower-stakes (there's no consent flow to build), but the popup UI is still a reasonable place to add a one-line "no data collected — see privacy policy" note, since it costs nothing and removes ambiguity.
**Why it happens:** It's tempting to treat "privacy policy URL" as the whole compliance surface because that's the field CWS's dashboard makes prominent.
**How to avoid:** Confirm during planning whether the existing popup (built in Phase 4) has room for a one-line privacy note; if not, this is a small, cheap addition rather than a blocker.
**Warning signs:** None — this is a should-do, not a hard requirement for a zero-data extension, but worth a deliberate yes/no decision rather than an oversight.

### Pitfall 5: Load-unpacked install instructions asserting unverified Chrome UI behaviour
**What goes wrong:** Writing README instructions that confidently state "Chrome will show/not show a persistent nag" or "extensions loaded via Load unpacked get auto-disabled after N days" based on blog-post claims that could not be corroborated against an official Chrome doc this session.
**Why it happens:** Search results for this exact question are dominated by low-quality SEO content — one of the top hits (`superchargebrowser.com`) was already flagged as an unreliable, contradicted-by-registry-data domain in this project's own prior `SUMMARY.md` research (see "Explicitly rejected as fabricated or unreliable" list). The one Google-owned source found (`support.google.com/chrome_webstore/answer/2811969`) describes auto-disabling of extensions installed via **silent/registry/policy sideloading**, explicitly not the Developer-Mode "Load unpacked" flow this project uses [VERIFIED via WebFetch of that page this session, quoted: "The extensions that Chrome turned off either didn't come from the Chrome Web Store or were determined unsafe" — no mention of Developer Mode or Load unpacked specifically].
**How to avoid:** Do not write specific claims about nag-popup wording or auto-disable timing into the README. State only what is verifiable: Developer Mode must be manually enabled, and Load unpacked must be repeated after Chrome updates that wipe local dev flags (rare but possible) or if the user profile resets. Add a `checkpoint:human-verify` step in the plan: load the actual `release` zip via Load unpacked on the author's real Chrome 152.x install and observe current behaviour firsthand before finalizing the README's wording.
**Warning signs:** README instructions that make specific promises about Chrome UI you have not personally observed on the current stable channel.

### Pitfall 6: Publishing to GitHub Releases before the repo has a remote
**What goes wrong:** `gh release create` requires a GitHub remote to exist; `git remote -v` in this repo currently returns **nothing** [VERIFIED: `git remote -v` run this session, empty output].
**Why it happens:** The project has been developed entirely locally so far (`.planning/` shows Phases 1-3 complete, but no push/remote setup task in any prior phase).
**How to avoid:** Add "create and push to a GitHub remote repo" as an explicit early task in this phase's plan — it's a prerequisite for both GitHub Pages (privacy policy hosting) and GitHub Releases, and it's easy to assume it already happened.
**Warning signs:** `gh repo view` or `git remote -v` returning nothing when the plan reaches the release step.

## Code Examples

### Extending verify-dist.mjs for description consistency (DIST-04)

```js
// Source: this project's own scripts/verify-dist.mjs, read in full this session (55 lines).
// Existing pattern (EXPECTED_PERMISSIONS/EXPECTED_HOST_PERMISSIONS) extended with a new constant.
export const EXPECTED_DESCRIPTION = 'Removes advertising from the YouTube watch page.'; // placeholder — lock the real sentence during planning

export function verify(distDir, { expectKey }) {
  // ...existing checks (key, permissions, host_permissions, rule_resources)...
  if (manifest.description !== EXPECTED_DESCRIPTION) {
    errors.push(`${distDir}: manifest.description "${manifest.description}" !== expected "${EXPECTED_DESCRIPTION}"`);
  }
  return errors;
}
```

### GitHub release creation (DIST-06)

```bash
# Source: gh CLI official usage pattern, corroborated by WebSearch (dev.to, GitHub Docs
# "Managing releases in a repository"), gh version 2.93.0 confirmed installed this session.
VERSION=$(node -p "require('./package.json').version")
npm run build   # produces release/yt-ad-skipper-$VERSION.zip via existing Phase 1 pipeline
gh release create "v$VERSION" \
  "release/yt-ad-skipper-$VERSION.zip" \
  --title "v$VERSION" \
  --notes-file RELEASE_NOTES.md
```

### Load-unpacked README instructions template (DIST-06, verifiable claims only)

```markdown
## Install from the GitHub release (no Chrome Web Store account needed)

1. Download `yt-ad-skipper-<version>.zip` from the
   [latest release](https://github.com/<owner>/<repo>/releases/latest) and unzip it.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder.
5. Open a YouTube watch page and reload the tab.

This is the only way to install an off-store build on Windows or macOS — Chrome has
refused external `.crx` installs on Windows since Chrome 33 and on macOS since Chrome 44.
Unlike the Chrome Web Store, this install path does not auto-update; re-download and
re-load a new zip for updates.
```
*(Deliberately omits any claim about auto-disable timing or nag-popup wording — see Pitfall 5.)*

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|---------------|--------|
| Data collection disclosed "if closely related to the extension's purpose" | All data collection must be disclosed regardless of relatedness, and disclosure must be prominent and in-product | Enforcement began 2026-08-01 [CITED: developer.chrome.com/blog/cws-policy-updates-2026] | Raises the bar for what counts as adequate disclosure — a listing-page-only privacy note is no longer sufficient even for extensions that collect data related to their purpose (moot for this extension, which collects none, but the in-product-disclosure norm is worth matching) |
| `webRequest`-blocking-based ad request analysis common in extension write-ups | `declarativeNetRequest`, which shows its own distinct install warning ("Block content on any page") | MV3 migration, already reflected in this project's Phase 1 permission set | This project already uses the MV3-correct API; the warning text itself should be listed in the permission-justification page for DNR specifically, distinct from `storage`'s (typically no-warning) permission |

**Deprecated/outdated:**
- Signed self-hosted `.crx` + `update_url` XML manifest as a GitHub-release distribution method: blocked on Windows since Chrome 33, macOS since Chrome 44 [CITED: developer.chrome.com/docs/extensions/how-to/distribute/install-extensions, corroborated by project's own STACK.md §7c]. Zip + Load-unpacked is the only viable off-store path for this author's platform.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|----------------|
| A1 | Chrome's current (152.x-era) behaviour toward extensions loaded via explicit Developer-Mode "Load unpacked" — specifically whether a persistent "Disable developer mode extensions" nag still appears, and whether such extensions get auto-disabled after any elapsed time — could not be confirmed against an official Chrome doc this session. Community sources conflict and one commonly-surfaced source was already flagged unreliable by this project's own prior research. | Common Pitfalls #5, Code Examples (README template) | If wrong, the GitHub-release install instructions could either overpromise a smooth experience (undermining trust when a nag appears) or underpromise (making users think something is broken when nothing is). Low technical risk, real trust/UX risk. Needs a `checkpoint:human-verify` task: load the real zip via Load unpacked on the author's own current Chrome and observe. |
| A2 | The exact wording Google currently requires/accepts for a "no data collected" Limited Use in-product disclosure has no official verbatim example — the disclosure-requirements page's guidance is conditional on "if your Product handles any user data," and does not explicitly address the zero-data case. | Standard Stack, Code Examples (privacy.html template) | Low risk — a clear, honest "we collect nothing, here's the technical proof" statement is very unlikely to be read as non-compliant, but the template above is this project's own composition, not a quoted official example. |
| A3 | GitHub Releases best practices (tag naming `vX.Y.Z`, attaching pre-built zips, `--notes-file`) are drawn from general community WebSearch results (dev.to, GitHub Docs summaries), not read directly from GitHub's official docs page in full. | Standard Stack, Don't Hand-Roll, Code Examples | Low risk — these are widely-agreed conventions, not contested; if wrong, the fix is a one-line `gh release edit` call, not a rebuild. |

## Open Questions

1. **What is the exact final purpose sentence?**
   - What we know: the roadmap suggests `"Removes advertising from the YouTube watch page."` as an illustrative example (from prior project research, not yet locked as the actual copy).
   - What's unclear: whether this exact wording is what the author wants to ship, or whether it needs adjustment once SURF-* (Phase 6, cosmetic/network layers) and SAFE-08 (Phase 7, enforcement dialog) are also live — the "single purpose" framing should describe the whole v1 feature set, not just Skip Core.
   - Recommendation: lock this sentence during `/gsd-discuss-phase` or at plan time, since it becomes a build-time constant (Pattern 1) — treat it as a locked decision, not something to bikeshed mid-implementation.

2. **Does the extension need a new icon, or just an adjusted color?**
   - What we know: the current icon is a red circle + white play/skip glyph (Pitfall 2).
   - What's unclear: whether a palette change alone (e.g., a different color than YouTube red) resolves the concern, or whether the shape itself (circle containing a triangle) reads as too close to a "play button" regardless of color.
   - Recommendation: this is a design decision, not a research question — flag for the planner to either commission new icon art or make an explicit, documented call that the existing icon is acceptable after a color change.

3. **Where does the GitHub repo get pushed, and under what visibility?**
   - What we know: no remote is currently configured (Pitfall 6).
   - What's unclear: repo name, whether it should be public from the start (required for a public GitHub Release + Pages anyway) or private until the CWS listing is live.
   - Recommendation: since both DIST-05 (privacy policy hosting) and DIST-06 (GitHub release) require a public GitHub repo, make repo creation/push an explicit first task in this phase's plan.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|--------------|-----------|---------|----------|
| `gh` CLI | GitHub release creation (DIST-06) | ✓ | 2.93.0 | — |
| `git` | Push to GitHub remote (prerequisite for DIST-05, DIST-06) | ✓ | 2.47.1.windows.2 | — |
| GitHub remote configured on this repo | GitHub Pages + GitHub Releases | ✗ | — | No fallback — must be created as a task in this phase. `git remote -v` returned empty this session. |
| `gh` authenticated session | `gh release create` | ✓ | logged in as `rrijvy`, scopes include `repo` | — |
| Chrome Web Store Developer Dashboard account | DIST-01 submission | Not verifiable from this environment | — | No fallback — requires the author's own Google account and the one-time $5 CWS developer registration fee (unverified in this session whether already paid; flag as a manual pre-submission check) |

**Missing dependencies with no fallback:**
- GitHub remote for this repository — must be created before GitHub Pages or GitHub Releases work.

**Missing dependencies with fallback:**
- None beyond the above; everything else needed (build pipeline, zip artifact, `gh` CLI) is already present.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.10 [VERIFIED: `package.json` devDependencies, read this session] |
| Config file | `vitest.config.ts` (`environment: 'node'`, `include: ['tests/**/*.test.ts']`) [VERIFIED: file read this session] |
| Quick run command | `npx vitest run tests/build/verify-dist.test.ts` |
| Full suite command | `npm run ci` (lint && typecheck && test && build) [VERIFIED: `package.json` scripts, read this session] |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|--------------------|--------------|
| DIST-04 | Manifest `description` field is present and matches the locked purpose sentence | unit (extends existing pattern) | `npx vitest run tests/build/verify-dist.test.ts` | ✅ file exists (`tests/build/verify-dist.test.ts`) — ❌ new assertion needs adding, Wave 0 gap |
| DIST-04 | README purpose line matches the manifest sentence | unit (new) | same file, new assertion reading `README.md` | ❌ Wave 0 gap — needs a small script/regex extraction, not currently present |
| DIST-05 | Bundle contains zero outbound network calls (backs the privacy claim) | unit (already exists, Phase 1) | `npx vitest run tests/build/scan-network.test.ts` | ✅ exists — no new work, this phase only needs to **reference** it in the privacy policy prose |
| DIST-05 | Privacy policy page exists and is reachable | manual / `checkpoint:human-verify` | Fetch the live GitHub Pages URL after DNS/Pages propagation and confirm 200, not automatable from within this repo's test suite | ❌ not automatable — human check required, since GitHub Pages is an external deploy target |
| DIST-01 | Store zip passes `verify-dist`/`scan-network`/`lint-permissions` before upload | unit (already exists, Phase 1) | `npm run verify` | ✅ exists |
| DIST-06 | Load-unpacked works from the exact GitHub release zip, on a clean profile, by a second person | manual / `checkpoint:human-verify` | Not automatable — this is explicitly a human-in-the-loop success criterion per the phase's own success criteria ("a second person can follow to a working install") | ❌ not automatable by design |

### Sampling Rate
- **Per task commit:** `npx vitest run tests/build/verify-dist.test.ts`
- **Per wave merge:** `npm run ci`
- **Phase gate:** Full suite green before `/gsd-verify-work`, plus the two manual checkpoints (privacy policy URL reachability, second-person Load-unpacked test) recorded as UAT items — this phase cannot be fully gated by automation, consistent with its nature as a submission/publishing phase rather than a code phase.

### Wave 0 Gaps
- [ ] `tests/build/verify-dist.test.ts` — extend with the new `description` field assertion (DIST-04)
- [ ] A small extraction check (script or test) comparing `README.md`'s purpose line against `manifest.description` (DIST-04) — no such helper exists yet
- [ ] No fixture/mock exists for "privacy policy page is live" or "GitHub release exists" — these are inherently external-state checks and should be UAT/checkpoint items, not unit tests

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|----------------|---------|--------------------|
| V2 Authentication | No | This phase has no authentication surface — CWS dashboard auth is Google's, `gh` auth is GitHub's, neither is code this project writes |
| V3 Session Management | No | Same as above |
| V4 Access Control | No | No access-control logic introduced |
| V5 Input Validation | No | No new user input surface — the manifest `description` field is a static string, not user input |
| V6 Cryptography | No | No cryptographic code introduced by this phase |

This phase's actual security-relevant surface is **disclosure accuracy**, not a code vulnerability class ASVS covers directly. The one control that matters is already built: the Phase 1 zero-outbound-network-request bundle scan (`scripts/scan-network.mjs`), which is what makes the privacy policy's "collects nothing" claim technically enforceable rather than just asserted.

### Known Threat Patterns for this phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|-----------------------|
| Privacy-policy/listing-copy drift from actual extension behavior (leads to store removal under CWS policy, not a technical exploit) | Repudiation (of the stated privacy claim) | Build-time consistency check (Pattern 1) + the existing `scan-network.mjs` invariant backing the "no data collected" claim with an automated guarantee rather than a promise |
| Trademark/branding confusion (icon or name implying YouTube affiliation) | Spoofing | New icon design, name review against CWS's impersonation clause — see Pitfall 2 |

## Sources

### Primary (HIGH confidence)
- [Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies) — single-purpose definition, impersonation prohibition; fetched and quoted directly this session
- [Chrome Web Store Limited Use Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use) — data-collection scope and in-product disclosure requirement; fetched and quoted directly this session
- [Chrome Web Store policy updates: Enhancing user privacy and platform integrity](https://developer.chrome.com/blog/cws-policy-updates-2026) — Aug 1 2026 enforcement date and scope; fetched and quoted directly this session
- [Disclosure Requirements](https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements) — conditional ("if your Product handles any user data") disclosure trigger; fetched directly this session, gap on zero-data case noted
- [Permissions reference — declarativeNetRequest / declarativeNetRequestWithHostAccess](https://developer.chrome.com/docs/extensions/reference/permissions-list) — exact install-time warning text; fetched and quoted directly this session
- [Supplying Images](https://developer.chrome.com/docs/webstore/images/) — icon/screenshot/promo-tile dimensions; fetched and quoted directly this session
- [Chrome Web Store review process](https://developer.chrome.com/docs/webstore/review-process) — rejected-update-leaves-listing-untouched (quoted verbatim), review turnaround; fetched and quoted directly this session
- [Manage extensions disabled by Chrome — Chrome Web Store Help](https://support.google.com/chrome_webstore/answer/2811969) — auto-disable applies to non-Web-Store-sourced extensions generally; does not specifically address Developer-Mode Load-unpacked; fetched directly this session
- This project's own repository, read directly this session: `src/manifest.config.ts`, `dist/store/manifest.json`, `package.json`, `README.md`, `scripts/verify-dist.mjs`, `.gitignore`, `icons/icon128.png`, `vite.config.ts`, `vitest.config.ts`, `tests/` directory listing, `git remote -v` output, `gh --version`/`gh auth status` output

### Secondary (MEDIUM confidence)
- WebSearch results corroborating GitHub Releases conventions for extension zips (dev.to, GitHub Docs summaries) — not read from GitHub's official docs in full text
- WebSearch results on CWS review turnaround and common rejection reasons (extensionradar.com, extensionfast.com, appbooster.net) — corroborate but do not exceed the primary `developer.chrome.com/docs/webstore/review-process` fetch above

### Tertiary (LOW confidence)
- Community/blog claims about the "Disable developer mode extensions" nag popup and load-unpacked auto-disable timing (medium/gHacks/superchargebrowser.com and similar) — explicitly flagged as unverified in Common Pitfalls #5 and Assumptions Log A1; `superchargebrowser.com` specifically was already named as an unreliable, fabrication-prone domain in this project's own prior `.planning/research/SUMMARY.md`

## Metadata

**Confidence breakdown:**
- CWS policy text (single purpose, Limited Use, disclosure, permission warnings, image sizes, review process) — HIGH — every claim was fetched directly from `developer.chrome.com` this session and quoted, not recalled from training data
- Load-unpacked UI behavior (nag popup, auto-disable timing) — LOW — no official source found; explicitly flagged for human verification
- Repo-specific findings (missing `description` field, icon branding conflict, missing git remote, existing zip artifact and gate scripts) — HIGH — all read directly from the filesystem this session, not inferred
- GitHub Releases mechanics — MEDIUM — standard, uncontested community convention, corroborated across multiple sources but not read from GitHub's docs verbatim

**Research date:** 2026-08-14
**Valid until:** CWS policy content — reasonably stable, revisit if a submission is attempted after ~30 days from this date (policy pages do change, and the Aug 2026 enforcement window is new enough that guidance may still be clarified). Load-unpacked UI behavior — revisit at time of actually writing the README, since it depends on the Chrome version installed at that moment, not on anything this research can pin down in advance.
