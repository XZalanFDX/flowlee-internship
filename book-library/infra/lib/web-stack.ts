import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cdk from 'aws-cdk-lib/core';
import type { Construct } from 'constructs';
import {
  BookLibraryBaseStack,
  type BookLibraryBaseStackProps,
} from './book-library-base-stack';

export class WebStack extends BookLibraryBaseStack {
  public readonly websiteBucket: s3.Bucket;
  public readonly distribution: cloudfront.Distribution;
  public readonly webUrl: string;

  constructor(
    scope: Construct,
    id: string,
    props: BookLibraryBaseStackProps = {}
  ) {
    super(scope, id, props);

    this.websiteBucket = this.createDisposableBucket('WebsiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    this.distribution = new cloudfront.Distribution(
      this,
      'WebsiteDistribution',
      {
        comment: 'Book Library static website distribution',
        defaultRootObject: 'index.html',
        defaultBehavior: {
          origin: origins.S3BucketOrigin.withOriginAccessControl(
            this.websiteBucket
          ),
          viewerProtocolPolicy:
            cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          compress: true,
        },
        errorResponses: [
          {
            httpStatus: 403,
            responseHttpStatus: 200,
            responsePagePath: '/index.html',
            ttl: cdk.Duration.minutes(5),
          },
          {
            httpStatus: 404,
            responseHttpStatus: 200,
            responsePagePath: '/index.html',
            ttl: cdk.Duration.minutes(5),
          },
        ],
      }
    );
    this.distribution.applyRemovalPolicy(cdk.RemovalPolicy.DESTROY);

    const webAppDir = path.resolve(__dirname, '../../apps/web');
    const nodeBinDir = path.dirname(process.execPath);

    new s3deploy.BucketDeployment(this, 'DeployWebsite', {
      sources: [
        s3deploy.Source.asset(webAppDir, {
          exclude: ['node_modules', 'node_modules/**', '.env', 'dist', 'dist/**'],
          bundling: {
            image: cdk.DockerImage.fromRegistry('node:22-alpine'),
            local: {
              tryBundle(outputDir: string): boolean {
                execFileSync('npm', ['run', 'build'], {
                  cwd: webAppDir,
                  stdio: 'inherit',
                  env: {
                    ...process.env,
                    PATH: `${nodeBinDir}:${process.env.PATH ?? ''}`,
                  },
                });
                fs.cpSync(path.join(webAppDir, 'dist'), outputDir, {
                  recursive: true,
                });
                return true;
              },
            },
          },
        }),
      ],
      destinationBucket: this.websiteBucket,
      distribution: this.distribution,
      distributionPaths: ['/*'],
      prune: true,
    });

    this.webUrl = `https://${this.distribution.distributionDomainName}`;

    new cdk.CfnOutput(this, 'WebUrl', {
      value: this.webUrl,
      description: 'Public CloudFront URL of the Book Library website',
    });

    new cdk.CfnOutput(this, 'WebBucketName', {
      value: this.websiteBucket.bucketName,
      description: 'Private S3 bucket storing the built website assets',
    });

    new cdk.CfnOutput(this, 'DistributionId', {
      value: this.distribution.distributionId,
      description: 'CloudFront distribution ID for the Book Library website',
    });
  }
}
