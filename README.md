<h1>
  <img src="./.github/banner.svg" alt="ViteHub Calories: send a meal by photo, voice, or text and get calories and protein back" width="100%">
</h1>

[![Built with ViteHub](https://comark-ui.onmax.me/badge.svg?label=built%20with&value=ViteHub&icon=package)](https://vitehub.dev)
[![Check](https://comark-ui.onmax.me/badge.svg?source=github-actions&repository=vite-hub%2Fcalories&workflow=check.yml&icon=github)](https://github.com/vite-hub/calories/actions/workflows/check.yml)
[![version](https://comark-ui.onmax.me/badge.svg?label=version&value=0.1.0)](./package.json)
[![license: MIT](https://comark-ui.onmax.me/badge.svg?label=license&value=MIT)](./LICENSE)

A starter template for a [ViteHub](https://vitehub.dev) Agent. Send a meal to a Telegram bot as a photo, a voice note, or text. The Agent estimates calories and protein, saves the meal, and shows your day in a Nuxt dashboard. You can correct or delete entries and ask about your journal in the same chat.

[Live demo](https://calories.onmax.me) · [Start](#start) · [Environment](#environment) · [Customize](#customize) · [Deploy](#deploy) · [Export data](#export-data) · [ViteHub docs](https://vitehub.dev/docs/agents)

An independent project by [@onmax](https://github.com/onmax). It's a working example, not a framework, so replace anything you don't need.

> [!WARNING]
> Calorie, protein, and portion estimates can be wrong. This is an experiment, not medical or dietary advice.

## Start

You need Node.js 24.15+, pnpm 10, an [OpenRouter](https://openrouter.ai) key, and a Telegram bot token from [@BotFather](https://t.me/BotFather).

Create your repository with [**Use this template**](https://github.com/vite-hub/calories/generate), or copy the files without Git history:

```sh
npx giget@latest gh:vite-hub/calories my-calories
cd my-calories
pnpm install
cp .env.example .env   # add OPENROUTER_API_KEY, TELEGRAM_TOKEN, and your numeric TELEGRAM_ALLOWED_USER_ID
pnpm db:migrate
pnpm dev
```

Open <http://localhost:3000> for the landing page and <http://localhost:3000/dashboard> for the dashboard. In dev, the Agent polls Telegram, so it needs no webhook. The [`vitehub` CLI](https://vitehub.dev/docs/development/cli) shows recent Agent runs. The [ViteHub Console](https://console.vitehub.dev) opens the deployed app (see [Deploy](#deploy)).

## Environment

The Server Env is declared in [`vitehub.env.ts`](./vitehub.env.ts). [`.env.example`](./.env.example) lists every name.

| Name | What it does | Required |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Meal estimates, replies, and voice transcription through OpenRouter. | Yes |
| `TELEGRAM_TOKEN` | The bot token from @BotFather. | Yes |
| `TELEGRAM_ALLOWED_USER_ID` | Your numeric Telegram user id. The bot ignores everyone else. | Yes |
| `TELEGRAM_WEBHOOK_SECRET` | Checks that webhook calls come from Telegram. | Production |
| `VITEHUB_DEPLOYMENT_URL` | The public origin. Telegram replies link to the dashboard with it. `CLOUDFLARE_WORKER_DOMAIN` sets it on deploy. | Production |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Provision, migrate, and deploy on Cloudflare. | Cloudflare deploy |
| `CLOUDFLARE_D1_DATABASE_ID` | An existing D1 database. Without it, `pnpm provision:cloudflare` creates one. | No |
| `CLOUDFLARE_WORKER_DOMAIN` | A custom domain for the Worker. Without it, the Worker uses `workers.dev`. | No |

## Customize

| Change | File |
| --- | --- |
| Channel, models, Capabilities, and reply hooks | [`server/agents/calories/agent.ts`](./server/agents/calories/agent.ts) |
| How meals are estimated and checked | [`server/agents/calories/instructions.md`](./server/agents/calories/instructions.md) |
| Database schema | [`server/databases/default/index.ts`](./server/databases/default/index.ts) |
| Dashboard and its data | [`app/pages/dashboard.vue`](./app/pages/dashboard.vue), [`server/collections/meals.ts`](./server/collections/meals.ts) |
| Public photo previews | [`server/api/meals/[id]/photo.get.ts`](./server/api/meals/%5Bid%5D/photo.get.ts) |
| Telegram message time zone (`timeZone`) | [`server/agents/calories/agent.ts`](./server/agents/calories/agent.ts) |
| Landing page | [`public/index.html`](./public/index.html) |
| Host, storage, and Nuxt modules | [`nuxt.config.ts`](./nuxt.config.ts) |

The Agent saves a meal first and confirms it only after checking the items and totals in the database. Run history goes to the same database, so a failed history write never loses a meal. The dashboard shows photo previews that ViteHub Blob resizes to 768 pixels with Photon and strips of camera metadata. Originals stay private. Photon reads photos up to 4 megapixels, which covers the photos Telegram sends to bots.

## Deploy

The template ships with the Cloudflare host (Workers, D1, and R2). ViteHub also has `vercel`, `netlify`, `deno`, and `node` hosts. Switch in `nuxt.config.ts` and check the [host support matrix](https://vitehub.dev/docs/frameworks-hosts/support-matrix).

For Cloudflare, add your Cloudflare credentials, `TELEGRAM_WEBHOOK_SECRET`, and optionally `CLOUDFLARE_WORKER_DOMAIN` to `.env`. Without a domain, the Worker deploys to `workers.dev`. Then provision the stores, or set `CLOUDFLARE_D1_DATABASE_ID` to use an existing database:

```sh
pnpm provision:cloudflare
pnpm db:migrate:remote
pnpm run deploy
pnpm telegram:webhook --url https://your-app.example        # preview
pnpm telegram:webhook:apply --url https://your-app.example --confirm-origin https://your-app.example
```

To open the deployed app in the [ViteHub Console](https://console.vitehub.dev), link it there with its URL, set the `VITEHUB_CONSOLE_KEY_CONSOLE_<ID>` line it shows with `wrangler secret put`, and select **Check connection**.

## Export data

```sh
pnpm data:export            # D1 and the retained Telegram history, with attachments, to .backups/
pnpm data:export:database   # D1 only
```

The full export needs the production Telegram values and `VITEHUB_DEPLOYMENT_URL` in `.env`. Telegram keeps only a limited history window, so export before you need to recover. Then compare the archive with D1 and resend only the meals that are missing.

## Checks

```sh
pnpm run doctor && pnpm typecheck && pnpm test && pnpm build
```

CI runs the same checks. The template pins a Nuxt 5 nightly and ViteHub 0.3.1 from npm, locked in `pnpm-lock.yaml`.

## License

[MIT](./LICENSE)
