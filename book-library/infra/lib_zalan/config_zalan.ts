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

function sanitizeOrigins(values: readonly unknown[]): string[] {
  return values
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && value !== '*');
}

export function normalizeAllowedWebOrigins(override?: readonly string[]): string[] {
  const cleaned = override ? sanitizeOrigins(override) : [];
  return cleaned.length > 0 ? cleaned : [...DEFAULT_ALLOWED_WEB_ORIGINS];
}

/**
 * Resolves the allowed browser CORS origins from explicit overrides,
 * CDK context (`-c webOrigin=...` or `-c allowedWebOrigins=...`),
 * environment (`BOOK_LIBRARY_WEB_ORIGIN`), or defaults.
 */
export function resolveAllowedWebOrigins(
  app: cdk.App,
  override?: string[]
): string[] {
  if (override && override.length > 0) {
    return normalizeAllowedWebOrigins(override);
  }

  const contextValue =
    app.node.tryGetContext('allowedWebOrigins') ??
    app.node.tryGetContext('webOrigin') ??
    process.env.BOOK_LIBRARY_WEB_ORIGIN;

  if (typeof contextValue === 'string') {
    return normalizeAllowedWebOrigins(contextValue.split(','));
  }

  if (Array.isArray(contextValue)) {
    return normalizeAllowedWebOrigins(contextValue);
  }

  return [...DEFAULT_ALLOWED_WEB_ORIGINS];
}
