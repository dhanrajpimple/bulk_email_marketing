# Dispatch — campaign workspace


The workspace opens on one simple page with five choices: **Send email**, **Email groups**, **Images**, **Email templates**, and **Settings**. Upload a sheet or choose a saved group, paste HTML or choose a saved template, add an image, send a test, then start the campaign. Sent emails and drafts are available below the five choices.

In **Settings**, choose the approved email address to send from and save it once. Tests, new campaigns, draft edits, and copies use this saved address automatically. Saving a sender also updates draft and paused campaigns; emails already sending or scheduled keep their current sender. Until a choice is saved, the first address in `ALLOWED_SENDERS` is used.

A React + Node workspace for one organisation using Amazon SES, Supabase/PostgreSQL and S3. No paid marketing-platform subscription is required by the code. Infrastructure usage can still incur charges.

## Features

- Password-only access (`12345678`, as requested), with HTTP-only sessions and login rate limits.
- CSV/XLSX import, heading mapping, normalization, duplicate/invalid-row reporting, saved audiences, contact search, tags and engagement segments.
- HTML composition, live sandboxed preview, four starter designs, saved reusable templates, preheader text, reply-to addresses and email personalization.
- Public S3 image upload, image library, copyable URLs, responsive linked offer images, and optional UTM website analytics tags.
- Draft creation/editing, duplication, scheduled sending with countdown, sequential sending, pause/resume, conservative retries and SES quota checks.
- Persistent open/click estimates, unsubscribe preferences, delivery/bounce/complaint events through a signed SNS webhook, campaign activity and CSV reports.
- Application send-attempt and media limits; no Redis or paid plugin needed.

## Start locally

Use Node.js 24 LTS:

```sh
npm ci
cp .env.example .env
chmod 600 .env
```

Edit `.env`: sender domain and approved sender addresses, postal address, AWS region, PUBLIC_URL, and a stable SESSION_SECRET (`openssl rand -hex 32`). Use your AWS development credentials locally, or the default SDK credential chain. Never put credentials in React/VITE variables. Run:

```sh
npm start
```

Open http://localhost:3000 and enter `12345678`. React and the API run in one process. The requested shared password grants access to audience data and sending; restrict the application to trusted users at the network/reverse proxy layer.

Application storage uses Supabase only. A missing DATABASE_URL stops startup; there is no local storage fallback. Existing SQLite data is not automatically imported.

For development, run `npm run server` and `npm run dev` in separate terminals and set PUBLIC_URL=http://localhost:5173. For production, use the built app with HTTPS.

## Supabase persistence

This project's `.env.example` selects `STORAGE_MODE=supabase`. Startup and migration require a real `DATABASE_URL` in this mode; they fail with a setup message if it is missing. Local and memory storage modes are not supported for running the app. Automated tests use isolated test databases.

```dotenv
STORAGE_MODE=supabase
DATABASE_URL=postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres
DATABASE_CA_FILE=
```

Copy your actual URI from Supabase; the host, project reference and password above are placeholders. Leave `DATABASE_CA_FILE` empty unless a CA certificate is needed. If needed, download the certificate from Supabase and set the path to that real file (not `.`).

Run **[supabase/setup.sql](supabase/setup.sql)** in **Supabase → SQL Editor → New query → Run**. It creates all 11 tables, foreign keys, indexes and RLS protections inside `dispatch`, preserving existing rows when rerun. In Table Editor, select the `dispatch` schema to inspect them. The backend uses PostgreSQL directly, so no Supabase anon key, service-role API key or frontend Supabase client is required. Then run `npm run db:migrate` to check the configured connection and `npm start` to launch the app.

1. Create/select a Supabase project. In **Connect**, copy the **Session pooler** PostgreSQL URI (port 5432, IPv4-compatible). Set DATABASE_URL in `.env`; URL-encode special characters in the database password. This is the database URI, not the Supabase project HTTP URL or anon key.
2. If your connection requires Supabase's CA certificate, download it from the dashboard and set DATABASE_CA_FILE to its absolute path. TLS certificate verification is enabled and cannot be bypassed by URL parameters.
3. Run `npm run db:migrate`, or start the app: it creates an isolated `dispatch` schema and required tables/indexes. If your DB role cannot create schema objects, run `supabase/setup.sql` in the Supabase SQL editor first, using an appropriately authorised backend database role afterward.
4. Tables have RLS enabled and the schema revokes PUBLIC access. Keep this schema out of the Supabase Data API's exposed schemas. The backend DB role must own/bypass RLS or have deliberate backend policies; the browser gets no database credentials. No anonymous RLS policies are created.
5. Keep one app instance/process. Campaigns, templates, contacts, suppression preferences, uploaded image metadata, engagement events and raw validated SNS event payloads persist here. Back up this database according to your retention needs. Raw upload spreadsheets are parsed in memory; mapped contacts are saved only when you save an audience or campaign.

Database failures stop sending rather than switching silently to temporary storage. Supabase free-plan quotas, inactivity/availability rules, backup support and retention can change; check your project dashboard before relying on it for scheduled mail.

## SES and sender domain

1. Own your domain separately; SENDER_DOMAIN does not purchase a domain or create mailboxes.
2. Attach the restricted role from `deploy/iam-policy.json`, replacing REGION, ACCOUNT_ID, YOUR_DOMAIN and approved sender addresses. The app checks ALLOWED_SENDERS and the role restricts ses:FromAddress. Prefer an EC2 instance role over stored AWS keys.
3. In **Domain & SES**, register your configured domain and add its DKIM CNAME records to your DNS provider. Refresh until verified. Configure DMARC and an appropriate SPF/custom MAIL FROM setup in DNS/SES without disrupting existing email services.
4. Request production access in the same SES region. Sandbox accounts can send only to verified recipients or simulator addresses. The app does not bypass AWS limits.
5. Set up a real reply mailbox separately. Configure SES account-level suppression for permanent bounces and complaints in the AWS console. Keep your mailing list permission-based.

SES acceptance is not delivery or inbox placement. No tool can guarantee inbox placement.

## S3 public image uploads

Create a dedicated bucket for public marketing images; do not use a bucket containing private documents. Keep ACLs disabled. Set:

```dotenv
S3_REGION=ap-south-1
S3_BUCKET=your-public-marketing-bucket
S3_PUBLIC_BASE_URL=https://your-public-marketing-bucket.s3.ap-south-1.amazonaws.com
MAX_IMAGE_BYTES=2097152
MAX_MEDIA_BYTES=104857600
```

The base URL may instead be a public CloudFront/custom HTTPS image domain whose origin maps the root to this bucket. It must serve the same `campaign-images/` prefix used by uploads.

- Add `deploy/s3-upload-policy.json` to the application's IAM role, replacing YOUR_IMAGE_BUCKET. PutObject and DeleteObject under campaign-images/ are needed; the app does not grant public write access, upload spreadsheets to S3, or change bucket permissions.
- For direct public S3 URLs, deliberately configure your bucket policy using `deploy/s3-public-read-policy.json`, granting GetObject only under campaign-images/. Relevant bucket/account Block Public Access settings must allow that policy. Do not disable unrelated protections or apply this to private files. A private S3 origin with public CloudFront delivery is also supported and can retain S3 Block Public Access.
- In **Images** or the composer, upload a PNG/JPEG/GIF/WebP image. The app checks file signatures and size, uses a random object key, sets the MIME type, and returns a public URL. SVG/HTML uploads are rejected. Actual public readability depends on your bucket/CloudFront configuration; the app does not probe or change it.
- Choose **Use in campaign**, enter the offer destination and description, and insert the image. Images stay at the image host; recipient clients may block remote images, so include offer text and a text link too.
- MAX_MEDIA_BYTES limits the cumulative uploaded bytes recorded by this database. Defaults: 2 MB per image, 100 MB cumulative. It does not meter S3 requests, bandwidth, assets uploaded outside the app, or historical objects after database deletion. Use the delete button in Images to remove an asset from S3 and the library. Deleting an image breaks its URLs in existing emails and templates; cached copies may remain visible. Versioned buckets retain older object versions according to their lifecycle rules. Failed S3 deletions preserve the library record so you can retry. Avoid expiring signed image URLs in email.

## Delivery, bounce and complaint reporting

1. Create an SES configuration set in the sender's region and set SES_CONFIGURATION_SET. Add its configuration-set ARN to the SES SendEmail IAM policy's Resource list if your policy uses resource restrictions.
2. Add an SNS event destination for **Delivery**, **Bounce**, **Complaint**, **Reject** and **DeliveryDelay**. Use a dedicated topic for this app and permit SES to publish using your account-scoped topic policy. Keep SNS raw message delivery **disabled**.
3. Set SES_SNS_TOPIC_ARN to the exact topic ARN. Subscribe an HTTPS endpoint: `https://your-app-domain/webhooks/ses`. The app validates the SNS signature and topic before confirming the subscription or accepting notifications.
4. SNS event payloads are saved before processing, deduplicated by external IDs, and reconciled with SES message IDs. A brief event-before-send-record race is retried by the worker. Permanent bounces and complaints add durable suppression entries. Transient/final bounces remain visible without necessarily suppressing a currently valid address.
5. Open/click tracking comes from the app's own optional pixel and redirects. Do not also enable SES open/click tracking on that configuration set if you want to avoid double wrapping. “Delivered” means accepted by the recipient mail server; it cannot prove inbox placement, reading or a reply. Actual email replies require a separate mailbox integration and are not captured here.

Keep PUBLIC_URL permanently reachable over HTTPS and SESSION_SECRET stable, so existing unsubscribe and signed offer links continue working. Tracking cannot work against localhost. Open/click counts can be missing or inflated by privacy proxies, image blocking and scanners. The app does not retain recipient IPs or user agents, but your proxy/AWS infrastructure may log requests separately.

## Email-only recipient sheets

Upload CSV or XLSX with a heading such as `email` followed by one email address per row. Select that column when importing an audience or composing a campaign. No name column is needed. Starter templates use general greetings, and contact tables and exports focus on email addresses. Existing stored names remain compatible.

## Workflow

1. **Audiences:** import CSV/XLSX (first worksheet), map unique first-row headings, confirm consent and save. Up to 5 MB / 10,000 rows. Tags apply to the saved audience import. Contact search shows up to 500 matches; export includes the full audience.
2. **Templates:** use one of four built-in designs or save a custom design. Reuse from the composer. In the composer, “Save design as template” saves HTML, subject and preheader without creating a send.
3. **Composer:** choose a saved audience or upload a one-off sheet. Saved-audience segments include exact tags, any recorded historical engagement, or no recorded engagement. The last group is an estimate, not proof someone did not read your email. Add offer images, reply-to, subject and preheader. Use {{email}} for personalization. Sheets only need an email column; no recipient names are required. Older templates using {{name}} use “there” when a name is missing. Set UTM tags for website analytics; these work with tracking disabled too. Email preheaders are inbox preview text, not search-engine SEO.
4. **Review:** send a test (up to 10/hour and within the global daily attempt limit). Test messages do not contribute to campaign engagement. Save a draft and review recipients and HTML. Existing drafts can edit content, but their recipient snapshot stays fixed; create a new campaign for another audience.
5. **Send/schedule:** start now or choose a future local date/time. The app stores UTC; the countdown shows time remaining. Scheduling needs the app running. If it was stopped at the scheduled time, it starts overdue scheduled work when restarted. Active campaigns become paused on restart; interrupted sends become unknown and are not retried automatically.
6. **Reports:** inspect estimated opens/clicks, recent event history, receiving-server deliveries, bounces, complaints, and suppressed addresses. Download CSV reports. Campaign detail displays up to 1,000 filtered recipients; CSV includes the full campaign (maximum 10,000).
7. **Suppression:** unsubscribe is recorded only on confirmation POST, including supported one-click POSTs. It applies across audiences and future imports. There is intentionally no one-click “resubscribe everyone” button. Manual blocks are supported. An in-flight send may finish after a pause or unsubscribe request.

The queue sends one person at a time. Explicit SES throttling errors retry up to five total attempts; uncertain network/5xx outcomes are marked unknown to avoid automatic duplicates. Review SES events before any manual resend.

## Cost controls and EC2

```dotenv
SEND_PER_SECOND=10
DAILY_SEND_LIMIT=1000
```

DAILY_SEND_LIMIT counts application send attempts, including tests and retries, per UTC calendar day, across restarts. The application pauses when this or the SES quota is reached. This is not a free-tier allowance or hard AWS billing cap. New domains should increase volume only as their reputation supports it.

Install Node 24 or Docker on one small EC2 instance. Use HTTPS via Nginx/Caddy and restrict SSH to your IP. Keep port 3000 private; for native Node behind Nginx set HOST=127.0.0.1. With one trusted proxy set PUBLIC_URL to your HTTPS hostname, COOKIE_SECURE=true and TRUST_PROXY=true. See `deploy/nginx.conf`.

Docker provides automatic restart:

```sh
docker compose up --build -d
```

Docker binds 127.0.0.1:3000; HOST must remain 0.0.0.0 inside the container. For EC2 role credentials in Docker, require IMDSv2 and configure an appropriate response hop limit (commonly 2 for bridge networking). If using DATABASE_CA_FILE in Docker, mount the certificate read-only and use its container path. Never bake .env or AWS credentials into the image.

Supabase stores the workspace remotely; it does not migrate old local data automatically. Run only one app replica; this is not a distributed worker implementation.

The code cannot promise free operation. EC2 compute, EBS, public IPv4, SES messages, S3 requests/storage/egress, SNS, CloudFront and Supabase quotas may incur costs or exhaust credits. Review current account eligibility and service pricing, create an AWS Budget/alerts, and monitor usage. The app does not automatically provision resources, change public-access settings or enroll paid services.

References: [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [S3 public access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/granting-public-access.html), [SES event publishing](https://docs.aws.amazon.com/ses/latest/dg/monitor-using-event-publishing.html), [SNS signature verification](https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html), [AWS Free Tier](https://aws.amazon.com/free/), [SES pricing](https://aws.amazon.com/ses/pricing/).

## Checks and limits

Run `npm test` and `npm run build`. Tests use fake configuration and local/embedded databases; they never send real messages or upload to AWS. Cloud authentication, public bucket readability, inbox rendering, and actual webhook subscriptions require your real configured services and are not proven by local tests.

One administrator workspace with HTML editing, not a complete commercial marketing automation platform. Multi-user roles, billing, visual drag-and-drop layout, drip journeys, automatic reply ingestion and live email-image countdown generation are not implemented. No paid marketing plugin is required. The supported countdown is the scheduled-send timer in the dashboard; email clients do not reliably run JavaScript countdowns.

## Audit — 28 November 2026

Local verification covers CSV mapping and deduplication, image upload commands and URL/metadata persistence with a mocked S3 client, saved audiences/templates, campaign drafts, signed unsubscribe confirmation, open/click recording, durable suppression, bounce reconciliation, daily limits, SQLite persistence, and PostgreSQL schema behavior with embedded PostgreSQL. These checks do not establish cloud readiness.

The local `.env` at audit time has no DATABASE_URL, S3_BUCKET, S3_PUBLIC_BASE_URL, SES_CONFIGURATION_SET or SES_SNS_TOPIC_ARN. That historical setup used local SQLite. The current app requires Supabase to start; image upload and SES callbacks also need their own configuration. Existing SQLite data is not automatically copied when Supabase is connected. AWS credentials being present does not prove their permissions or SES domain/production status.

To finish live acceptance:

1. Configure the Supabase session-pooler DATABASE_URL and run `npm run db:migrate`. Verify saved contacts, campaigns, image metadata, events and suppressions in the dispatch schema after an app restart.
2. Configure the dedicated S3 bucket and permanent HTTPS image base URL using the policies in deploy/. Upload a real image, open its returned URL without signing in, insert it in a template and inspect it in a test inbox.
3. Configure permanent public HTTPS hosting, verified SES identity and production access. Supply the configuration set and SNS topic, then confirm the HTTPS webhook subscription.
4. Send a deliberately authorised test to your own mailbox. Confirm personalization, image, destination links, plain-text body and unsubscribe footer. Confirm unsubscribe via POST and verify the address is skipped in a later campaign and after reimport.
5. Use the SES mailbox simulator to exercise delivery/bounce/complaint callbacks and verify persisted reports/suppressions. Simulator messages may be billed. Do not test complaints with an actual subscriber.
6. Review account-specific AWS credits, expiration and billing alarms before enabling audience sends. App limits do not cap all AWS charges.

AWS pricing checked on 28 November 2026: new accounts may receive up to $200 in eligible credits, with the free plan available for six months. The current SES pricing page describes pricing-plan changes effective 21 July 2026; do not assume older claims of 3,000 free monthly messages or 62,000 free EC2 emails apply to your account. Confirm your region, plan and remaining credits in AWS Billing. S3, compute, network traffic and event infrastructure have their own pricing. See [current SES pricing](https://aws.amazon.com/ses/pricing/) and [AWS Free Tier](https://aws.amazon.com/free/).

## Email settings

In Settings, choose Yes or No for open/click tracking, set the default reply address, edit your full business address and unsubscribe link text, and review or add blocked addresses. Click Save settings. Preferences are stored in the existing `dispatch.settings` table; no additional SQL migration is needed. Tracking starts off and can only be enabled when PUBLIC_URL is configured as a public HTTPS address. Saving applies the tracking choice to new emails, existing drafts and paused emails. Emails already running or scheduled retain their tracking choice, and historical results are preserved. The address and unsubscribe wording apply to future sends, including tests. The unsubscribe link stays included, and suppressed addresses remain blocked. A public reachable app is needed for recipient links to work.
