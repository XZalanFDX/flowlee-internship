import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cdk from 'aws-cdk-lib/core';
import type { Construct } from 'constructs';
import {
  BookLibraryBaseStack,
  type BookLibraryBaseStackProps,
} from './book-library-base-stack';
import { DEFAULT_ALLOWED_WEB_ORIGINS } from './config';

export interface DataStackProps extends BookLibraryBaseStackProps {
  /**
   * Allowed web origins for direct browser S3 presigned uploads/views.
   * Defaults to the local Vite website origin (`http://localhost:5173`).
   */
  readonly allowedWebOrigins?: string[];
}

export class DataStack extends BookLibraryBaseStack {
  public readonly booksTable: dynamodb.Table;
  public readonly bookCoversBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: DataStackProps = {}) {
    super(scope, id, props);

    const allowedOrigins =
      props.allowedWebOrigins && props.allowedWebOrigins.length > 0
        ? props.allowedWebOrigins
        : [...DEFAULT_ALLOWED_WEB_ORIGINS];

    this.booksTable = new dynamodb.Table(this, 'BooksTable', {
      partitionKey: {
        name: 'bookId',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    this.bookCoversBucket = this.createDisposableBucket('BookCoversBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      lifecycleRules: [
        {
          id: 'AbortIncompleteMultipartUploadsAfter1Day',
          abortIncompleteMultipartUploadAfter: cdk.Duration.days(1),
        },
      ],
      cors: [
        {
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.HEAD,
          ],
          allowedOrigins,
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
    });

    new cdk.CfnOutput(this, 'BooksTableName', {
      value: this.booksTable.tableName,
      description: 'DynamoDB table name for storing books',
    });

    new cdk.CfnOutput(this, 'CoversBucketName', {
      value: this.bookCoversBucket.bucketName,
      description: 'Private S3 bucket name for storing book cover images',
    });
  }
}
