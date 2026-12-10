import type {
  APIGatewayProxyEvent,
  APIGatewayProxyResult,
} from 'aws-lambda';
import type {
  ApiErrorResponse,
  ApiErrorStatus,
  FieldError,
} from '@book-library/shared';

const DEFAULT_LOCAL_ORIGIN = 'http://localhost:5173';

function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS?.trim();
  if (!raw) {
    return [DEFAULT_LOCAL_ORIGIN];
  }
  const parsed = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item !== '*');
  return parsed.length > 0 ? parsed : [DEFAULT_LOCAL_ORIGIN];
}

export function buildCorsHeaders(
  requestOrigin?: string
): Record<string, string> {
  const allowedOrigins = getAllowedOrigins();
  const normalizedRequestOrigin = requestOrigin?.trim();
  const matchedOrigin =
    normalizedRequestOrigin && allowedOrigins.includes(normalizedRequestOrigin)
      ? normalizedRequestOrigin
      : allowedOrigins[0];

  return {
    'Access-Control-Allow-Origin': matchedOrigin,
    'Access-Control-Allow-Headers':
      'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,x-api-key',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    Vary: 'Origin',
  };
}

export interface ErrorResponseOptions {
  errors?: string[];
  fieldErrors?: FieldError[];
  retryAfterSeconds?: number;
}

export class ApiHttpError extends Error {
  readonly statusCode: ApiErrorStatus;
  readonly errors?: string[];
  readonly fieldErrors?: FieldError[];
  readonly retryAfterSeconds?: number;

  constructor(
    statusCode: ApiErrorStatus,
    message: string,
    options: ErrorResponseOptions = {}
  ) {
    super(message);
    this.name = 'ApiHttpError';
    this.statusCode = statusCode;
    this.errors = options.errors;
    this.fieldErrors = options.fieldErrors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  requestOrigin?: string
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      ...buildCorsHeaders(requestOrigin),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  };
}

export function noContentResponse(
  requestOrigin?: string
): APIGatewayProxyResult {
  return {
    statusCode: 204,
    headers: {
      ...buildCorsHeaders(requestOrigin),
    },
    body: '',
  };
}

export function errorResponse(
  statusCode: ApiErrorStatus,
  message: string,
  options: ErrorResponseOptions = {},
  requestOrigin?: string
): APIGatewayProxyResult {
  let payload: ApiErrorResponse;

  if (statusCode === 429) {
    payload = {
      statusCode: 429,
      message,
      ...(options.errors ? { errors: options.errors } : {}),
      ...(options.fieldErrors ? { fieldErrors: options.fieldErrors } : {}),
      ...(options.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: options.retryAfterSeconds }
        : {}),
    };
  } else {
    payload = {
      statusCode,
      message,
      ...(options.errors ? { errors: options.errors } : {}),
      ...(options.fieldErrors ? { fieldErrors: options.fieldErrors } : {}),
    };
  }

  return jsonResponse(statusCode, payload, requestOrigin);
}

export function parseJsonBody(
  rawBody: string | null | undefined,
  isBase64Encoded = false,
  allowEmpty = false
): unknown {
  if (rawBody === null || rawBody === undefined || rawBody.trim() === '') {
    if (allowEmpty) {
      return {};
    }
    throw new ApiHttpError(400, 'Request body is required', {
      errors: ['request body is required'],
    });
  }

  const decoded = isBase64Encoded
    ? Buffer.from(rawBody, 'base64').toString('utf8')
    : rawBody;

  if (allowEmpty && decoded.trim() === '') {
    return {};
  }

  try {
    return JSON.parse(decoded) as unknown;
  } catch {
    throw new ApiHttpError(400, 'Invalid JSON body', {
      errors: ['request body must be valid JSON'],
    });
  }
}

export function decodeBookId(rawBookId: string | undefined): string {
  if (!rawBookId || rawBookId.trim() === '') {
    throw new ApiHttpError(400, 'bookId path parameter is required', {
      errors: ['bookId is required'],
      fieldErrors: [{ field: 'bookId', message: 'bookId is required' }],
    });
  }

  try {
    return decodeURIComponent(rawBookId).trim();
  } catch {
    throw new ApiHttpError(400, 'Invalid bookId path parameter', {
      errors: ['bookId contains invalid URL encoding'],
    });
  }
}

export function assertOnlyAllowedQueryParams(
  queryParams: Record<string, string | undefined> | null | undefined,
  allowedKeys: ReadonlySet<string>
): void {
  if (!queryParams) {
    return;
  }
  const unknownErrors: string[] = [];
  const fieldErrors: FieldError[] = [];

  for (const key of Object.keys(queryParams)) {
    if (!allowedKeys.has(key)) {
      const message = `unknown query parameter "${key}" is not allowed`;
      unknownErrors.push(message);
      fieldErrors.push({ field: key, message });
    }
  }

  if (unknownErrors.length > 0) {
    throw new ApiHttpError(400, 'Invalid query parameters', {
      errors: unknownErrors,
      fieldErrors,
    });
  }
}

export function withErrorHandling(
  fn: (event: APIGatewayProxyEvent) => Promise<APIGatewayProxyResult>
): (event: APIGatewayProxyEvent) => Promise<APIGatewayProxyResult> {
  return async (
    event: APIGatewayProxyEvent
  ): Promise<APIGatewayProxyResult> => {
    const requestOrigin = event.headers?.origin ?? event.headers?.Origin;
    const corsHeaders = buildCorsHeaders(requestOrigin);

    try {
      if (event.httpMethod?.toUpperCase() === 'OPTIONS') {
        return noContentResponse(requestOrigin);
      }
      const result = await fn(event);
      return {
        ...result,
        headers: {
          ...result.headers,
          ...corsHeaders,
        },
      };
    } catch (error) {
      if (error instanceof ApiHttpError) {
        return errorResponse(
          error.statusCode,
          error.message,
          {
            errors: error.errors,
            fieldErrors: error.fieldErrors,
            retryAfterSeconds: error.retryAfterSeconds,
          },
          requestOrigin
        );
      }

      console.error('Unhandled API error:', error);
      return errorResponse(500, 'Internal server error', {}, requestOrigin);
    }
  };
}
