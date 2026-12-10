import type * as cdk from 'aws-cdk-lib/core';

export const AWS_REGION = 'eu-central-1';

export const LOCAL_WEB_ORIGIN = 'http://localhost:5173';

export const CLOUDFRONT_WEB_ORIGIN = 'https://d2ouldtx5bzfo4.cloudfront.net';

export const DEFAULT_ALLOWED_WEB_ORIGINS: readonly string[] = [
  CLOUDFRONT_WEB_ORIGIN,
  LOCAL_WEB_ORIGIN,
];

export const PROJECT_TAG = {
  key: 'project',
  value: 'book-library',
} as const;

export const BOOK_LIBRARY_ENV: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: AWS_REGION,
};

export const STACK_NAMES = {
  data: 'Data',
  api: 'Api',
  web: 'Web',
  agent: 'Agent',
} as const;

/**
 * Resolves the allowed browser CORS origins from explicit overrides,
 * CDK context (`-c webOrigin=...` or `-c allowedWebOrigins=...`),
 * environment (`BOOK_LIBRARY_WEB_ORIGIN`), or defaults to `http://localhost:5173`.
 * Wildcard `*` is filtered out so browser CORS stays restricted to the website address.
 */
export function resolveAllowedWebOrigins(
  app: cdk.App,
  override?: string[]
): string[] {
  if (override && override.length > 0) {
    const filtered = override.map((o) => o.trim()).filter((o) => o && o !== '*');
    if (filtered.length > 0) {
      return filtered;
    }
  }

  const contextValue =
    app.node.tryGetContext('allowedWebOrigins') ??
    app.node.tryGetContext('webOrigin') ??
    process.env.BOOK_LIBRARY_WEB_ORIGIN;

  if (typeof contextValue === 'string' && contextValue.trim() !== '') {
    const parsed = contextValue
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0 && o !== '*');
    if (parsed.length > 0) {
      return parsed;
    }
  }

  if (Array.isArray(contextValue)) {
    const parsed = contextValue
      .filter((o): o is string => typeof o === 'string')
      .map((o) => o.trim())
      .filter((o) => o.length > 0 && o !== '*');
    if (parsed.length > 0) {
      return parsed;
    }
  }

  return [...DEFAULT_ALLOWED_WEB_ORIGINS];
}
