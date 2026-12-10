import * as cdk from 'aws-cdk-lib/core';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';

/**
 * Creates an S3 bucket configured for clean teardown via `cdk destroy`
 * (`RemovalPolicy.DESTROY` and `autoDeleteObjects: true`).
 */
export function createDisposableBucket(
  scope: Construct,
  id: string,
  props: s3.BucketProps = {}
): s3.Bucket {
  return new s3.Bucket(scope, id, {
    blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
    encryption: s3.BucketEncryption.S3_MANAGED,
    enforceSSL: true,
    ...props,
    removalPolicy: props.removalPolicy ?? cdk.RemovalPolicy.DESTROY,
    autoDeleteObjects: props.autoDeleteObjects ?? true,
  });
}
