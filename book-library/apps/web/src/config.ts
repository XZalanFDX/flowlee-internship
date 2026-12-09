export interface WebAppConfig {
  readonly apiBaseUrl: string;
  readonly apiKey: string;
  readonly useMock: boolean;
  readonly mockForceError: boolean;
}

function readEnvString(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readEnvBoolean(value: string | undefined): boolean {
  return readEnvString(value).toLowerCase() === 'true';
}

export const appConfig: WebAppConfig = {
  apiBaseUrl: readEnvString(import.meta.env.VITE_API_BASE_URL),
  apiKey: readEnvString(import.meta.env.VITE_API_KEY),
  useMock: readEnvBoolean(import.meta.env.VITE_USE_MOCK),
  mockForceError: readEnvBoolean(import.meta.env.VITE_MOCK_FORCE_ERROR),
};
