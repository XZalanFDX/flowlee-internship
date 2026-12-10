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
} from './book-library-base-stack';
import { DEFAULT_ALLOWED_WEB_ORIGINS, LOCAL_WEB_ORIGIN } from './config';

export const BOOK_LIBRARY_API_KEY_NAME = 'BookLibraryApiKey';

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

    const allowedOrigins =
      props.allowedWebOrigins && props.allowedWebOrigins.length > 0
        ? props.allowedWebOrigins.filter((origin) => origin !== '*')
        : [...DEFAULT_ALLOWED_WEB_ORIGINS];
    const primaryOrigin = allowedOrigins[0] ?? LOCAL_WEB_ORIGIN;
    const allowedOriginsEnv = allowedOrigins.join(',');

    const lambdasDir = path.resolve(
      __dirname,
      '../../services/api/src/lambdas'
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
      'createBook.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grantWriteData(this.createBookFunction);

    // 2. GET /books -> Read-only on BooksTable
    this.listBooksFunction = createEndpointLambda(
      'ListBooksFunction',
      'listBooks.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grantReadData(this.listBooksFunction);

    // 3. GET /books/{bookId} -> GetItem only on BooksTable
    this.getBookFunction = createEndpointLambda(
      'GetBookFunction',
      'getBook.ts',
      { BOOKS_TABLE_NAME: props.booksTable.tableName }
    );
    props.booksTable.grant(this.getBookFunction, 'dynamodb:GetItem');

    // 4. PUT /books/{bookId} -> GetItem + PutItem only on BooksTable
    this.updateBookFunction = createEndpointLambda(
      'UpdateBookFunction',
      'updateBook.ts',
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
      'deleteBook.ts',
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
      'requestCoverUpload.ts',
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
      'getCoverView.ts',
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

    const typedGatewayErrors: Array<{
      id: string;
      type: apigateway.ResponseType;
      statusCode?: string;
      bodyStatusCode: number;
    }> = [
      {
        id: 'BadRequestBodyResponse',
        type: apigateway.ResponseType.BAD_REQUEST_BODY,
        statusCode: '400',
        bodyStatusCode: 400,
      },
      {
        id: 'BadRequestParametersResponse',
        type: apigateway.ResponseType.BAD_REQUEST_PARAMETERS,
        statusCode: '400',
        bodyStatusCode: 400,
      },
      {
        id: 'UnauthorizedResponse',
        type: apigateway.ResponseType.UNAUTHORIZED,
        statusCode: '403',
        bodyStatusCode: 403,
      },
      {
        id: 'InvalidApiKeyResponse',
        type: apigateway.ResponseType.INVALID_API_KEY,
        statusCode: '403',
        bodyStatusCode: 403,
      },
      {
        id: 'AccessDeniedResponse',
        type: apigateway.ResponseType.ACCESS_DENIED,
        statusCode: '403',
        bodyStatusCode: 403,
      },
      {
        id: 'MissingAuthTokenResponse',
        type: apigateway.ResponseType.MISSING_AUTHENTICATION_TOKEN,
        statusCode: '404',
        bodyStatusCode: 404,
      },
      {
        id: 'ResourceNotFoundResponse',
        type: apigateway.ResponseType.RESOURCE_NOT_FOUND,
        statusCode: '404',
        bodyStatusCode: 404,
      },
      {
        id: 'ThrottledResponse',
        type: apigateway.ResponseType.THROTTLED,
        statusCode: '429',
        bodyStatusCode: 429,
      },
      {
        id: 'QuotaExceededResponse',
        type: apigateway.ResponseType.QUOTA_EXCEEDED,
        statusCode: '429',
        bodyStatusCode: 429,
      },
      {
        id: 'Default4xxResponse',
        type: apigateway.ResponseType.DEFAULT_4XX,
        bodyStatusCode: 400,
      },
      {
        id: 'Default5xxResponse',
        type: apigateway.ResponseType.DEFAULT_5XX,
        bodyStatusCode: 500,
      },
    ];

    for (const gwError of typedGatewayErrors) {
      this.booksApi.addGatewayResponse(gwError.id, {
        type: gwError.type,
        statusCode: gwError.statusCode,
        responseHeaders: gatewayCorsHeaders,
        templates: {
          'application/json': `{"statusCode":${gwError.bodyStatusCode},"message":$context.error.messageString}`,
        },
      });
    }

    const protectedMethodOptions: apigateway.MethodOptions = {
      apiKeyRequired: true,
    };

    const booksResource = this.booksApi.root.addResource('books');
    booksResource.addMethod(
      'POST',
      new apigateway.LambdaIntegration(this.createBookFunction, {
        proxy: true,
      }),
      protectedMethodOptions
    );
    booksResource.addMethod(
      'GET',
      new apigateway.LambdaIntegration(this.listBooksFunction, { proxy: true }),
      protectedMethodOptions
    );

    const bookByIdResource = booksResource.addResource('{bookId}');
    bookByIdResource.addMethod(
      'GET',
      new apigateway.LambdaIntegration(this.getBookFunction, { proxy: true }),
      protectedMethodOptions
    );
    bookByIdResource.addMethod(
      'PUT',
      new apigateway.LambdaIntegration(this.updateBookFunction, {
        proxy: true,
      }),
      protectedMethodOptions
    );
    bookByIdResource.addMethod(
      'DELETE',
      new apigateway.LambdaIntegration(this.deleteBookFunction, {
        proxy: true,
      }),
      protectedMethodOptions
    );

    const bookCoverResource = bookByIdResource.addResource('cover');
    bookCoverResource.addMethod(
      'POST',
      new apigateway.LambdaIntegration(this.requestCoverUploadFunction, {
        proxy: true,
      }),
      protectedMethodOptions
    );
    bookCoverResource.addMethod(
      'GET',
      new apigateway.LambdaIntegration(this.getCoverViewFunction, {
        proxy: true,
      }),
      protectedMethodOptions
    );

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
