import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cdk from 'aws-cdk-lib/core';
import * as cr from 'aws-cdk-lib/custom-resources';
import type { Construct } from 'constructs';
import {
  BookLibraryBaseStack,
  type BookLibraryBaseStackProps,
} from './book-library-base-stack_zalan';
import { normalizeAllowedWebOrigins } from './config_zalan';

export interface AgentStackProps extends BookLibraryBaseStackProps {
  readonly booksApi: apigateway.RestApi;
  readonly booksApiKey: apigateway.IApiKey;
  readonly allowedWebOrigins?: string[];
}

export class AgentStack extends BookLibraryBaseStack {
  public readonly conversationsTable: dynamodb.Table;
  public readonly agentChatFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: AgentStackProps) {
    super(scope, id, props);

    const allowedOrigins = normalizeAllowedWebOrigins(props.allowedWebOrigins);

    this.conversationsTable = new dynamodb.Table(this, 'ConversationsTable', {
      partitionKey: {
        name: 'conversationId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const agentDir = path.resolve(__dirname, '../../services/agent');
    const agentSrcDir = path.join(agentDir, 'src_zalan');
    const venvPython = path.join(agentDir, '.venv/bin/python3');
    const pythonBin = fs.existsSync(venvPython) ? venvPython : 'python3';
    const requirementsFile = path.join(agentDir, 'requirements.txt');

    const agentLogGroup = new logs.LogGroup(this, 'AgentChatFunctionLogs', {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    this.agentChatFunction = new lambda.Function(this, 'AgentChatFunction', {
      runtime: lambda.Runtime.PYTHON_3_12,
      architecture: lambda.Architecture.ARM_64,
      handler: 'lambda_handler_zalan.handler',
      timeout: cdk.Duration.seconds(30),
      memorySize: 1024,
      logGroup: agentLogGroup,
      environment: {
        CONVERSATIONS_TABLE_NAME: this.conversationsTable.tableName,
        BOOK_LIBRARY_API_URL: props.booksApi.url,
        BOOK_LIBRARY_API_KEY_ID: props.booksApiKey.keyId,
        ALLOWED_ORIGINS: allowedOrigins.join(','),
      },
      code: lambda.Code.fromAsset(agentSrcDir, {
        exclude: ['__pycache__', '__pycache__/**', '*.pyc', 'cli_zalan.py'],
        bundling: {
          image: lambda.Runtime.PYTHON_3_12.bundlingImage,
          local: {
            tryBundle(outputDir: string): boolean {
              execFileSync(
                pythonBin,
                [
                  '-m',
                  'pip',
                  'install',
                  '--quiet',
                  '--target',
                  outputDir,
                  '--platform',
                  'manylinux2014_aarch64',
                  '--implementation',
                  'cp',
                  '--python-version',
                  '3.12',
                  '--only-binary=:all:',
                  '-r',
                  requirementsFile,
                ],
                { stdio: 'inherit' }
              );
              for (const entry of fs.readdirSync(agentSrcDir)) {
                if (entry.endsWith('.py') && entry !== 'cli_zalan.py') {
                  fs.copyFileSync(
                    path.join(agentSrcDir, entry),
                    path.join(outputDir, entry)
                  );
                }
              }
              return true;
            },
          },
        },
      }),
    });
    this.agentChatFunction.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);

    this.conversationsTable.grantReadWriteData(this.agentChatFunction);

    // Least-privilege Bedrock permission: Amazon Nova Lite only
    this.agentChatFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'bedrock:InvokeModel',
          'bedrock:InvokeModelWithResponseStream',
        ],
        resources: [
          `arn:aws:bedrock:${this.region}::foundation-model/amazon.nova-lite-v1:0`,
          'arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0',
          `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/eu.amazon.nova-lite-v1:0`,
        ],
      })
    );

    // Allow the agent Lambda to read the API key value from API Gateway at runtime
    this.agentChatFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['apigateway:GET'],
        resources: [
          `arn:aws:apigateway:${this.region}::/apikeys/${props.booksApiKey.keyId}`,
        ],
      })
    );

    // Import BooksApi into AgentStack scope to avoid cross-stack cyclic dependencies
    const importedApi = apigateway.RestApi.fromRestApiAttributes(
      this,
      'ImportedBooksApi',
      {
        restApiId: props.booksApi.restApiId,
        rootResourceId: props.booksApi.restApiRootResourceId,
      }
    );

    const chatResource = importedApi.root.addResource('chat');
    chatResource.addCorsPreflight({
      allowOrigins: allowedOrigins,
      allowMethods: ['POST', 'OPTIONS'],
      allowHeaders: [...apigateway.Cors.DEFAULT_HEADERS, 'x-api-key'],
    });

    const postChatMethod = chatResource.addMethod(
      'POST',
      new apigateway.LambdaIntegration(this.agentChatFunction, { proxy: true }),
      { apiKeyRequired: true }
    );

    // Redeploy the BooksApi prod stage so POST /chat is immediately live
    const deployChatRoute = new cr.AwsCustomResource(
      this,
      'DeployChatRouteToProdStage',
      {
        onCreate: {
          service: 'APIGateway',
          action: 'createDeployment',
          parameters: {
            restApiId: props.booksApi.restApiId,
            stageName: 'prod',
            description: 'Deploy POST /chat route from Agent stack',
          },
          physicalResourceId: cr.PhysicalResourceId.of(
            `chat-deployment-${this.node.addr}`
          ),
        },
        onUpdate: {
          service: 'APIGateway',
          action: 'createDeployment',
          parameters: {
            restApiId: props.booksApi.restApiId,
            stageName: 'prod',
            description: 'Update POST /chat route from Agent stack',
          },
          physicalResourceId: cr.PhysicalResourceId.of(
            `chat-deployment-${this.node.addr}`
          ),
        },
        policy: cr.AwsCustomResourcePolicy.fromStatements([
          new iam.PolicyStatement({
            actions: ['apigateway:POST'],
            resources: [
              `arn:aws:apigateway:${this.region}::/restapis/${props.booksApi.restApiId}/deployments`,
            ],
          }),
        ]),
      }
    );
    deployChatRoute.node.addDependency(postChatMethod);

    new cdk.CfnOutput(this, 'ConversationsTableName', {
      value: this.conversationsTable.tableName,
      description: 'DynamoDB table name for storing chat conversations (7-day TTL)',
    });

    new cdk.CfnOutput(this, 'AgentFunctionName', {
      value: this.agentChatFunction.functionName,
      description: 'Python Strands Agent Lambda function name',
    });

    new cdk.CfnOutput(this, 'ChatUrl', {
      value: `${props.booksApi.url}chat`,
      description: 'POST /chat endpoint URL',
    });
  }
}
