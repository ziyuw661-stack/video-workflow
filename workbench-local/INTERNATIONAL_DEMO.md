# ORIN international demo · 2026-12-03

Open the single local workbench at `http://127.0.0.1:3015/`. The top-right Language selector switches between English and 简体中文. The preference is stored as `settings.uiLanguage` in the signed-in member's own workspace. A workspace with existing records and no preference stays in Chinese; a new empty workspace starts in English. UI language does not change video narration, subtitles, voice, or an existing task.

## Product positioning

ORIN helps creators build a repeatable video style, turn ideas into finished videos, and manage their content and channels in one workspace. The Style Studio develops reusable styles from a reference or brief. Create Video applies an available style to a new topic. The Video Library shows production and review status.

## Working features in this local version

- Sign-in and self-registration, account-isolated workspaces.
- Create Video with a creative brief, a working style sample, production settings, and a job that enters the existing review flow.
- Style Studio reference analysis, preview generation, edits, and saved styles within current engine capabilities.
- Video Library, review, asset and channel management, schedules, and existing English voiceover.
- Pricing & Usage reads actual job, saved style, recurring series, and channel counts from the member workspace.

## Plans & Billing catalog

The plan cards and comparison table read one catalog in `pricing.js`. Monthly USD prices are Free $0, Creator $19, Pro $49, and Team $99. Annual billing shows effective monthly rates of $0, $15, $39, and $79, with annual charges of $0, $180, $468, and $948. The annual savings are $0, $48, $120, and $240. The cycle toggle is functional and defaults to annual.

Generation credits and standard-video counts are plan terms, not active balances or guaranteed numbers of videos for every format. Credit costs depend on format, length, and model. Subscription, checkout, billing, credit ledgers, plan enforcement, priority queue, and multi-platform auto publishing are not enabled. Plan selection explains this and does not change data or collect payment. The authenticated `/api/billing/status` endpoint currently returns Free and no credit ledger. The UI trusts only that server response for subscription status; importable workspace settings cannot activate a paid plan. Actual job and style counts still come from workspace records. No frontend button can activate billing or credits.

## Current limits

The language catalog covers the primary demo paths and common controls. Some deep operational panels and server-returned error messages still use Chinese and need a subsequent catalog pass. There is no first-login questionnaire in the current local product, so no questionnaire was fabricated for this demo. Existing voice choices depend on installed models; unsupported multilingual voiceover, voice cloning, and voice conversion are not presented as completed capabilities. Date/time values from existing records are not converted to another timezone, and financial records remain in their original currency; USD appears only in the displayed plan prices.

## Verification

- `node --check i18n.js`, `node --check app.js`, `node --check pages.js` passed.
- `node --test`: 13 passed.
- The restarted `3015` server returned HTTP 200 for `/i18n.js` and `/api/session`.
- Browser inspection confirmed the English sign-in form and responsive layout. Signed-in English pages and a real generation were not exercised in this pass; the existing signed-in browser was minimized and no credentials were entered into a new browser session.

The pre-change code and `team.json` snapshot are stored under `_backup/i18n-20261203/` on this machine. Keep the data backup private.
