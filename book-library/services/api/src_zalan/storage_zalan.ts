import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { BOOK_LIMITS, type Book } from '@book-library/shared';
import { ApiHttpError } from './http_zalan';

export const PRESIGNED_URL_TTL_SECONDS = BOOK_LIMITS.coverLinkExpiresInSeconds;

const ddbClient = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});

const s3Client = new S3Client({
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

function getBooksTableName(): string {
  const tableName = process.env.BOOKS_TABLE_NAME?.trim();
  if (!tableName) {
    throw new ApiHttpError(
      500,
      'BOOKS_TABLE_NAME environment variable is not configured'
    );
  }
  return tableName;
}

function getCoversBucketName(): string {
  const bucketName = process.env.COVERS_BUCKET_NAME?.trim();
  if (!bucketName) {
    throw new ApiHttpError(
      500,
      'COVERS_BUCKET_NAME environment variable is not configured'
    );
  }
  return bucketName;
}

export async function putBookItem(book: Book): Promise<void> {
  await ddbClient.send(
    new PutCommand({
      TableName: getBooksTableName(),
      Item: book,
    })
  );
}

export async function getBookItem(bookId: string): Promise<Book | null> {
  const result = await ddbClient.send(
    new GetCommand({
      TableName: getBooksTableName(),
      Key: { bookId },
    })
  );
  return (result.Item as Book | undefined) ?? null;
}

export async function scanBookItems(): Promise<Book[]> {
  const tableName = getBooksTableName();
  const items: Book[] = [];
  let exclusiveStartKey: Record<string, unknown> | undefined;

  do {
    const result = await ddbClient.send(
      new ScanCommand({
        TableName: tableName,
        ExclusiveStartKey: exclusiveStartKey,
      })
    );
    if (result.Items) {
      items.push(...(result.Items as Book[]));
    }
    exclusiveStartKey = result.LastEvaluatedKey as
      | Record<string, unknown>
      | undefined;
  } while (exclusiveStartKey);

  return items;
}

export async function deleteBookItem(bookId: string): Promise<void> {
  await ddbClient.send(
    new DeleteCommand({
      TableName: getBooksTableName(),
      Key: { bookId },
    })
  );
}

export async function deleteCoverObject(coverKey: string): Promise<void> {
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: getCoversBucketName(),
      Key: coverKey,
    })
  );
}

export async function coverObjectExists(coverKey: string): Promise<boolean> {
  try {
    await s3Client.send(
      new HeadObjectCommand({
        Bucket: getCoversBucketName(),
        Key: coverKey,
      })
    );
    return true;
  } catch (error) {
    const err = error as {
      name?: string;
      $metadata?: { httpStatusCode?: number };
    };
    if (
      err.name === 'NotFound' ||
      err.name === 'NoSuchKey' ||
      err.$metadata?.httpStatusCode === 404
    ) {
      return false;
    }
    throw error;
  }
}

export async function createCoverUploadUrl(params: {
  coverKey: string;
  contentType: string;
  contentLength?: number;
  expiresInSeconds?: number;
}): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: getCoversBucketName(),
    Key: params.coverKey,
    ContentType: params.contentType,
    ...(params.contentLength !== undefined
      ? { ContentLength: params.contentLength }
      : {}),
  });

  const signableHeaders = new Set<string>(['host', 'content-type']);
  const unhoistableHeaders = new Set<string>();
  if (params.contentLength !== undefined) {
    signableHeaders.add('content-length');
    unhoistableHeaders.add('content-length');
  }

  return getSignedUrl(s3Client, command, {
    expiresIn: params.expiresInSeconds ?? PRESIGNED_URL_TTL_SECONDS,
    signableHeaders,
    unhoistableHeaders,
  });
}

export async function createCoverViewUrl(params: {
  coverKey: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: getCoversBucketName(),
    Key: params.coverKey,
  });

  return getSignedUrl(s3Client, command, {
    expiresIn: params.expiresInSeconds ?? PRESIGNED_URL_TTL_SECONDS,
  });
}
