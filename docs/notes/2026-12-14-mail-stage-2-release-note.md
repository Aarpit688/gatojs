# Release note: mail API stage 2 (squash body for `feat(mail)`, `feat(gato-cli)`)

GatoJS releases are cut by semantic-release from the squash commits (ADR-54), so this text is the body of the squash merge of `feat/mail-stage-2` and the source for the GitHub release. See ADR-94.

## What changed

- Queued delivery: with `jobs` enabled, `delivery: "auto"` (the default) queues mail that is not sensitive. `delivery: "direct"` sends now. `idempotencyKey` and `tx` (outbox row in the caller's transaction) are new options.
- Organization context: `organizationId`, `replyTo` and `senderName`; the layout shows the organization name.
- Email branding: `branding.email` (logo, colors, footer) in `src/gato.config.ts`. `EmailLayout` and `EmailButton` are public in `@/shared/lib/mail/layout`.
- Replacing a core email without eject: `overrideEmail` and `modules.<key>.emails` in `src/gato.config.ts`. New catalog kind `emails` in `EXTENSION_POINTS.md` (four ids).
- Attachments: in-memory bytes for direct mail, storage references for queued mail. At most 10, a MIME allow-list with extension match, `MAIL_MAX_MESSAGE_BYTES` (default 10 MiB, maximum 40 MiB).
- A `mail` tab in the dev console.
- Versions: core 0.66.0, jobs 0.11.0, storage 0.3.0 (both require core `>=0.66.0`), `@gatojs/env` 0.5.0, gato-cli 0.29.0, gatoFormat 17.

## Behavior change

- With `jobs` enabled, module mail is queued when `delivery` is not set (module mail is queued when jobs is enabled). The result has `id: null` and there is no "sent" confirmation. Pass `delivery: "direct"` where the caller needs the provider result. Sensitive mail is never queued.

## Upgrade

- gatoFormat 16 -> 17: run `gato update`. gato-cli 0.29.0 reads formats 13 to 17; an older gato-cli stops with "update gato-cli".
- Optional: set `MAIL_MAX_MESSAGE_BYTES`.

## Accepted risks

- R1: see "Behavior change" above.
- `organizationId` in a web request is not compared with the session: callers pass `getOrgContext().organizationId`.
- L1: punycode addresses are not redacted specially.
- L2: the actor and service mode are not recorded on queued mail.
- L6: the 40 MiB `MAIL_MAX_MESSAGE_BYTES` maximum exceeds Resend's limit after base64; keep it at or below about 30 MiB with Resend.
- L7: the job handler's `ctx` is optional for direct callers.
- M2: the outbox keeps the body of queued mail for 7 days after dispatch.
- R2: branding is global; per-organization logos and colors are not supported.
- R3: a replaced core template does not receive later copy fixes from GatoJS.
- R6: logos from `APP_URL` do not load for recipients when `APP_URL` is `localhost`; test with mailpit and a public URL.
- Organization name in the header: with public sign-up and `MULTI_ORG=true`, any user can choose the organization name that appears under the project logo in mail; React escapes it. Projects with open sign-up should review organization names.
- Templates must set `sensitive: true` explicitly. Module mail is now queued by default, so a template carrying a magic link, token or one-time code without `sensitive: true` stores that token in the outbox and in Redis for up to 7 days.

## Follow-ups

- A human may add `src/shared/lib/mail/attachments.ts`, `override.ts` and `queue.ts` to the `critical` list of `mutation-gate.json` (R5); an agent does not.
- Docs site (`gatojs-docs`): queueing, branding, overriding a core email, attachments, `MAIL_MAX_MESSAGE_BYTES`.
- Copy overrides wait for the project i18n override layer (DX 2).
- `.strict()` and length caps on the send-mail job payload schema.
- An architecture test requiring templates with `*Url` or `token` props to set `sensitive`.
