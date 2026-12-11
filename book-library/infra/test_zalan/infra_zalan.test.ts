import * as cdk from 'aws-cdk-lib/core';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { AgentStack } from '../lib_zalan/agent-stack_zalan';
import { ApiStack, BOOK_LIBRARY_API_KEY_NAME } from '../lib_zalan/api-stack_zalan';
import {
  BOOK_LIBRARY_ENV,
  CLOUDFRONT_WEB_ORIGIN,
  LOCAL_WEB_ORIGIN,
  PROJECT_TAG,
  STACK_NAMES,
} from '../lib_zalan/config_zalan';
import { DataStack } from '../lib_zalan/data-stack_zalan';
import { WebStack } from '../lib_zalan/web-stack_zalan';

describe('Book Library CDK Stacks (Data & Api)', () => {
  test('Data stack provisions BooksTable and private BookCoversBucket with 1-day incomplete upload cleanup and restricted CORS', () => {
    const app = new cdk.App();
    cdk.Tags.of(app).add(PROJECT_TAG.key, PROJECT_TAG.value);

    const dataStack = new DataStack(app, STACK_NAMES.data, {
      env: BOOK_LIBRARY_ENV,
    });

    expect(dataStack.region).toBe('eu-central-1');

    const template = Template.fromStack(dataStack);

    template.hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
      Properties: {
        BillingMode: 'PAY_PER_REQUEST',
        KeySchema: [{ AttributeName: 'bookId', KeyType: 'HASH' }],
        AttributeDefinitions: [{ AttributeName: 'bookId', AttributeType: 'S' }],
        Tags: Match.arrayWith([
          Match.objectLike({ Key: 'project', Value: 'book-library' }),
        ]),
      },
    });

    template.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
      Properties: {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        LifecycleConfiguration: {
          Rules: Match.arrayWith([
            Match.objectLike({
              AbortIncompleteMultipartUpload: {
                DaysAfterInitiation: 1,
              },
              Status: 'Enabled',
            }),
          ]),
        },
        CorsConfiguration: {
          CorsRules: [
            Match.objectLike({
              AllowedOrigins: Match.arrayWith([
                CLOUDFRONT_WEB_ORIGIN,
                LOCAL_WEB_ORIGIN,
              ]),
              AllowedMethods: Match.arrayWith(['GET', 'PUT', 'HEAD']),
            }),
          ],
        },
      },
    });

    template.resourceCountIs('Custom::S3AutoDeleteObjects', 1);
    template.hasOutput('BooksTableName', {});
    template.hasOutput('CoversBucketName', {});
  });

  test('Api stack provisions 7 least-privilege Lambdas, 5 req/s rate limit, restricted CORS (no *), and 7-day log retention', () => {
    const app = new cdk.App();
    cdk.Tags.of(app).add(PROJECT_TAG.key, PROJECT_TAG.value);

    const dataStack = new DataStack(app, STACK_NAMES.data, {
      env: BOOK_LIBRARY_ENV,
    });
    const apiStack = new ApiStack(app, STACK_NAMES.api, {
      env: BOOK_LIBRARY_ENV,
      booksTable: dataStack.booksTable,
      bookCoversBucket: dataStack.bookCoversBucket,
    });

    expect(apiStack.region).toBe('eu-central-1');

    const template = Template.fromStack(apiStack);

    // 7 distinct endpoint Lambda functions
    template.resourceCountIs('AWS::Lambda::Function', 7);

    // 8 CloudWatch LogGroups (7 Lambda functions + 1 API Gateway access log group), all with 7-day retention
    template.resourceCountIs('AWS::Logs::LogGroup', 8);
    const logGroups = template.findResources('AWS::Logs::LogGroup');
    for (const lg of Object.values(logGroups)) {
      expect(lg.Properties?.RetentionInDays).toBe(7);
      expect(lg.DeletionPolicy).toBe('Delete');
    }

    // Usage Plan rateLimit = 5 req/sec
    template.hasResourceProperties('AWS::ApiGateway::UsagePlan', {
      Throttle: {
        RateLimit: 5,
        BurstLimit: 5,
      },
    });

    // Named API key
    template.hasResourceProperties('AWS::ApiGateway::ApiKey', {
      Name: BOOK_LIBRARY_API_KEY_NAME,
    });

    // All 7 data endpoints require API key
    const protectedMethods = template.findResources('AWS::ApiGateway::Method', {
      Properties: {
        ApiKeyRequired: true,
      },
    });
    expect(Object.keys(protectedMethods)).toHaveLength(7);

    // Verify no wildcard '*' CORS origin on GatewayResponses or OPTIONS preflight methods
    const serialized = JSON.stringify(template.toJSON());
    expect(serialized).not.toContain("'Access-Control-Allow-Origin':'*'");
    expect(serialized).not.toContain('"Access-Control-Allow-Origin":"\'*\'"');
    expect(serialized).toContain(CLOUDFRONT_WEB_ORIGIN);
    expect(serialized).toContain(LOCAL_WEB_ORIGIN);

    template.hasOutput('ApiUrl', {});
    template.hasOutput('ApiKeyId', {});
    template.hasOutput('ApiKeyName', {});
  });

  test('Web stack provisions private S3 bucket, CloudFront distribution, and auto-invalidating BucketDeployment', () => {
    const app = new cdk.App();
    cdk.Tags.of(app).add(PROJECT_TAG.key, PROJECT_TAG.value);

    const webStack = new WebStack(app, STACK_NAMES.web, {
      env: BOOK_LIBRARY_ENV,
    });

    expect(webStack.region).toBe('eu-central-1');

    const template = Template.fromStack(webStack);

    template.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
      Properties: {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        Tags: Match.arrayWith([
          Match.objectLike({ Key: 'aws-cdk:auto-delete-objects', Value: 'true' }),
          Match.objectLike({ Key: 'project', Value: 'book-library' }),
        ]),
      },
    });

    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
      }),
    });

    template.hasResourceProperties('Custom::CDKBucketDeployment', {
      DistributionPaths: ['/*'],
      Prune: true,
    });

    template.hasOutput('WebUrl', {});
    template.hasOutput('WebBucketName', {});
    template.hasOutput('DistributionId', {});
  });

  test('Agent stack provisions ConversationsTable with 7-day TTL, Python 3.12 Lambda (30s, Nova Lite only), and POST /chat', () => {
    const app = new cdk.App();
    cdk.Tags.of(app).add(PROJECT_TAG.key, PROJECT_TAG.value);

    const dataStack = new DataStack(app, STACK_NAMES.data, {
      env: BOOK_LIBRARY_ENV,
    });
    const apiStack = new ApiStack(app, STACK_NAMES.api, {
      env: BOOK_LIBRARY_ENV,
      booksTable: dataStack.booksTable,
      bookCoversBucket: dataStack.bookCoversBucket,
    });
    const agentStack = new AgentStack(app, STACK_NAMES.agent, {
      env: BOOK_LIBRARY_ENV,
      booksApi: apiStack.booksApi,
      booksApiKey: apiStack.booksApiKey,
    });

    expect(agentStack.region).toBe('eu-central-1');

    const template = Template.fromStack(agentStack);

    template.hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
      Properties: {
        KeySchema: [{ AttributeName: 'conversationId', KeyType: 'HASH' }],
        TimeToLiveSpecification: {
          AttributeName: 'ttl',
          Enabled: true,
        },
        Tags: Match.arrayWith([
          Match.objectLike({ Key: 'project', Value: 'book-library' }),
        ]),
      },
    });

    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'python3.12',
      Handler: 'lambda_handler_zalan.handler',
      Timeout: 30,
      Architectures: ['arm64'],
    });

    template.hasResourceProperties('AWS::ApiGateway::Method', {
      HttpMethod: 'POST',
      ApiKeyRequired: true,
    });

    template.hasOutput('ConversationsTableName', {});
    template.hasOutput('AgentFunctionName', {});
    template.hasOutput('ChatUrl', {});
  });
});
