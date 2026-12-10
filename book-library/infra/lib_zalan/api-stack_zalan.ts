import * as path from 'node:path';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import * as cdk from 'aws-cdk-lib/core';
import type { Construct } from 'constructs';
import {
  BookLibraryBaseStack,
  type BookLibraryBaseStackProps,
} from './book-library-base-stack_zalan';
import { LOCAL_WEB_ORIGIN, normalizeAllowedWebOrigins } from './config_zalan';

export const BOOK_LIBRARY_API_KEY_NAME = 'BookLibraryApiKey';

const GATEWAY_ERROR_RESPONSES: ReadonlyArray<
  readonly [string, apigateway.ResponseType, number, string?]
> = [
  ['BadRequestBodyResponse', apigateway.ResponseType.BAD_REQUEST_BODY, 400, '400'],
  ['BadRequestParametersResponse', apigateway.ResponseType.BAD_REQUEST_PARAMETERS, 400, '400'],
  ['UnauthorizedResponse', apigateway.ResponseType.UNAUTHORIZED, 403, '403'],
  ['InvalidApiKeyResponse', apigateway.ResponseType.INVALID_API_KEY, 403, '403'],
  ['AccessDeniedResponse', apigateway.ResponseType.ACCESS_DENIED, 403, '403'],
  ['MissingAuthTokenResponse', apigateway.ResponseType.MISSING_AUTHENTICATION_TOKEN, 404, '404'],
  ['ResourceNotFoundResponse', apigateway.ResponseType.RESOURCE_NOT_FOUND, 404, '404'],
  ['ThrottledResponse', apigateway.ResponseType.THROTTLED, 429, '429'],
  ['QuotaExceededResponse', apigateway.ResponseType.QUOTA_EXCEEDED, 429, '429'],
  ['Default4xxResponse', apigateway.ResponseType.DEFAULT_4XX, 400],
  ['Default5xxResponse', apigateway.ResponseType.DEFAULT_5XX, 500],
];

export interface ApiStackProps extends BookLibraryBaseStackProps {
  readonly booksTable: dynamodb.ITable;
  readonly bookCoversBucket: s3.IBucket;
  /**
   * Allowed web origins for browser CORS (no `*` wildcard).
   * Defaults to `['http://localhost:5173']`.
   */
  readonly allowedWebOrigins?: string[];
}

export class ApiStack extends BookLibraryBaseStack {
  public readonly createBookFunction: nodejs.NodejsFunction;
  public readonly listBooksFunction: nodejs.NodejsFunction;
  public readonly getBookFunction: nodejs.NodejsFunction;
  public readonly updateBookFunction: nodejs.NodejsFunction;
  public readonly deleteBookFunction: nodejs.NodejsFunction;
  public readonly requestCoverUploadFunction: nodejs.NodejsFunction;
  public readonly getCoverViewFunction: nodejs.NodejsFunction;

  public readonly booksApi: apigateway.RestApi;
  public readonly booksApiKey: apigateway.IApiKey;
  public readonly booksUsagePlan: apigateway.UsagePlan;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const allowedOrigins = normalizeAllowedWebOrigins(props.allowedWebOrigins);
    const primaryOrigin = allowedOrigins[0] ?? LOCAL_WEB_ORIGIN;
    const allowedOriginsEnv = allowedOrigins.join(',');

    const lambdasDir = path.resolve(
      __dirname,
      '../../services/api/src_zalan/lambdas_zalan'
    );

    const createEndpointLambda = (
      constructId: string,
      fileName: string,
      environment: Record<string, string>
    ): nodejs.NodejsFunction => {
      const logGroup = new logs.LogGroup(this, `${constructId}Logs`, {
        retention: logs.RetentionDays.ONE_WEEK,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      });

      const fn = new nodejs.NodejsFunction(this, constructId, {
        runtime: lambda.Runtime.NODEJS_22_X,
        entry: path.join(lambdasDir, fileName),
        handler: 'handler',
        timeout: cdk.Duration.seconds(15),
        memorySize: 256,
        logGroup,
        environment: {
          ALLOWED_ORIGINS: allowedOriginsEnv,
          ...environment,
        },
        bundling: {
          minify: true,
          sourceMap: true,
          externalModules: [],
        },
      });
      fn.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);
      return fn;
    };

    // 1. POST /books -> PutItem only on BooksTable
    this.createBookFunction = createEndpointLambda(
      'CreateBookFunction',
      'createBook_zalan.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grantWriteData(this.createBookFunction);

    // 2. GET /books -> Read-only on BooksTable
    this.listBooksFunction = createEndpointLambda(
      'ListBooksFunction',
      'listBooks_zalan.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grantReadData(this.listBooksFunction);

    // 3. GET /books/{bookId} -> GetItem only on BooksTable
    this.getBookFunction = createEndpointLambda(
      'GetBookFunction',
      'getBook_zalan.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grant(this.getBookFunction, 'dynamodb:GetItem');

    // 4. PUT /books/{bookId} -> GetItem + PutItem only on BooksTable
    this.updateBookFunction = createEndpointLambda(
      'UpdateBookFunction',
      'updateBook_zalan.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grant(
      this.updateBookFunction,
      'dynamodb:GetItem',
      'dynamodb:PutItem'
    );

    // 5. DELETE /books/{bookId} -> GetItem + DeleteItem on BooksTable, DeleteObject on covers/*
    this.deleteBookFunction = createEndpointLambda(
      'DeleteBookFunction',
      'deleteBook_zalan.ts',
      {
        BOOKS_TABLE_NAME: props.booksTable.tableName,
        COVERS_BUCKET_NAME: props.bookCoversBucket.bucketName,
      }
    );
    props.booksTable.grant(
      this.deleteBookFunction,
      'dynamodb:GetItem',
      'dynamodb:DeleteItem'
    );
    props.bookCoversBucket.grantDelete(this.deleteBookFunction, 'covers/*');

    // 6. POST /books/{bookId}/cover -> GetItem + PutItem on BooksTable, Put + Delete on covers/*
    this.requestCoverUploadFunction = createEndpointLambda(
      'RequestCoverUploadFunction',
      'requestCoverUpload_zalan.ts',
      {
        BOOKS_TABLE_NAME: props.booksTable.tableName,
        COVERS_BUCKET_NAME: props.bookCoversBucket.bucketName,
      }
    );
    props.booksTable.grant(
      this.requestCoverUploadFunction,
      'dynamodb:GetItem',
      'dynamodb:PutItem'
    );
    props.bookCoversBucket.grantPut(
      this.requestCoverUploadFunction,
      'covers/*'
    );
    props.bookCoversBucket.grantDelete(
      this.requestCoverUploadFunction,
      'covers/*'
    );

    // 7. GET /books/{bookId}/cover -> GetItem on BooksTable, Read (HeadObject + GetObject) on BookCoversBucket
    this.getCoverViewFunction = createEndpointLambda(
      'GetCoverViewFunction',
      'getCoverView_zalan.ts',
      {
        BOOKS_TABLE_NAME: props.booksTable.tableName,
        COVERS_BUCKET_NAME: props.bookCoversBucket.bucketName,
      }
    );
    props.booksTable.grant(this.getCoverViewFunction, 'dynamodb:GetItem');
    props.bookCoversBucket.grantRead(this.getCoverViewFunction);

    // API Gateway access log group with 7-day retention
    const apiAccessLogGroup = new logs.LogGroup(this, 'BooksApiAccessLogs', {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    this.booksApi = new apigateway.RestApi(this, 'BooksApi', {
      restApiName: 'BookLibraryApi',
      description: 'Book Library REST API with API Key protection',
      cloudWatchRole: true,
      cloudWatchRoleRemovalPolicy: cdk.RemovalPolicy.DESTROY,
      deployOptions: {
        stageName: 'prod',
        throttlingRateLimit: 5,
        throttlingBurstLimit: 5,
        accessLogDestination: new apigateway.LogGroupLogDestination(
          apiAccessLogGroup
        ),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields({
          caller: false,
          httpMethod: true,
          ip: true,
          protocol: true,
          requestTime: true,
          resourcePath: true,
          responseLength: true,
          status: true,
          user: false,
        }),
      },
      apiKeySourceType: apigateway.ApiKeySourceType.HEADER,
      defaultCorsPreflightOptions: {
        allowOrigins: allowedOrigins,
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: [...apigateway.Cors.DEFAULT_HEADERS, 'x-api-key'],
      },
    });
    this.booksApi.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);

    const gatewayCorsHeaders: Record<string, string> = {
      'Access-Control-Allow-Origin': `'${primaryOrigin}'`,
      'Access-Control-Allow-Headers':
        "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,x-api-key'",
      'Access-Control-Allow-Methods': "'GET,POST,PUT,DELETE,OPTIONS'",
      Vary: "'Origin'",
    };

    for (const [id, type, bodyStatusCode, statusCode] of GATEWAY_ERROR_RESPONSES) {
      this.booksApi.addGatewayResponse(id, {
        type,
        statusCode,
        responseHeaders: gatewayCorsHeaders,
        templates: {
          'application/json': `{"statusCode":${bodyStatusCode},"message":$context.error.messageString}`,
        },
      });
    }

    const addProtectedMethod = (
      resource: apigateway.IResource,
      httpMethod: string,
      fn: lambda.IFunction
    ) => {
      resource.addMethod(
        httpMethod,
        new apigateway.LambdaIntegration(fn, { proxy: true }),
        { apiKeyRequired: true }
      );
    };

    const booksResource = this.booksApi.root.addResource('books');
    addProtectedMethod(booksResource, 'POST', this.createBookFunction);
    addProtectedMethod(booksResource, 'GET', this.listBooksFunction);

    const bookByIdResource = booksResource.addResource('{bookId}');
    addProtectedMethod(bookByIdResource, 'GET', this.getBookFunction);
    addProtectedMethod(bookByIdResource, 'PUT', this.updateBookFunction);
    addProtectedMethod(bookByIdResource, 'DELETE', this.deleteBookFunction);

    const bookCoverResource = bookByIdResource.addResource('cover');
    addProtectedMethod(bookCoverResource, 'POST', this.requestCoverUploadFunction);
    addProtectedMethod(bookCoverResource, 'GET', this.getCoverViewFunction);

    this.booksApiKey = this.booksApi.addApiKey('BooksApiKey', {
      apiKeyName: BOOK_LIBRARY_API_KEY_NAME,
      description: 'API key for Book Library web frontend and clients',
    });
    this.booksApiKey.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);

    this.booksUsagePlan = this.booksApi.addUsagePlan('BooksApiUsagePlan', {
      name: 'BookLibraryUsagePlan',
      throttle: {
        rateLimit: 5,
        burstLimit: 5,
      },
      quota: {
        limit: 10_000,
        period: apigateway.Period.DAY,
      },
      apiStages: [
        {
          api: this.booksApi,
          stage: this.booksApi.deploymentStage,
        },
      ],
    });
    this.booksUsagePlan.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);
    this.booksUsagePlan.addApiKey(this.booksApiKey);

    new cdk.CfnOutput(this, 'ApiUrl', {
      value: this.booksApi.url,
      description: 'Base URL of the Book Library REST API',
    });

    new cdk.CfnOutput(this, 'ApiKeyId', {
      value: this.booksApiKey.keyId,
      description:
        'API Gateway API Key ID (find under API Gateway -> API Keys)',
    });

    new cdk.CfnOutput(this, 'ApiKeyName', {
      value: BOOK_LIBRARY_API_KEY_NAME,
      description: 'API Gateway API Key Name in the AWS Console',
    });
  }
}
