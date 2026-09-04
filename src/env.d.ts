/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Keystatic GitHub App — OAuth client ID. */
  readonly KEYSTATIC_GITHUB_CLIENT_ID: string;
  /** Keystatic GitHub App — OAuth client secret (server only). */
  readonly KEYSTATIC_GITHUB_CLIENT_SECRET: string;
  /** Random string signing Keystatic's session cookie. */
  readonly KEYSTATIC_SECRET: string;
  /** GitHub App slug, used by the admin UI's "install app" link. */
  readonly PUBLIC_KEYSTATIC_GITHUB_APP_SLUG: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
