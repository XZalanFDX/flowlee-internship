import * as cdk from 'aws-cdk-lib/core';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import { BOOK_LIBRARY_ENV } from './config_zalan';
import { createDisposableBucket } from './s3-helpers_zalan';

export interface BookLibraryBaseStackProps extends cdk.StackProps {
  /** Optional deployment stage label for future Data/Api/Web/Agent stacks. */
  readonly stage?: string;
}

/**
 * Base stack providing shared defaults (`eu-central-1`, disposable S3 helper)
 * for the upcoming Data, Api, Web, and Agent stacks.
 */
export class BookLibraryBaseStack extends cdk.Stack {
  readonly stage: string;

  constructor(
    scope: Construct,
    id: string,
    props: BookLibraryBaseStackProps = {}
  ) {
    super(scope, id, {
      ...props,
      env: props.env ?? BOOK_LIBRARY_ENV,
    });

    this.stage = props.stage ?? 'dev';
  }

  public createDisposableBucket(
    id: string,
    props?: s3.BucketProps
  ): s3.Bucket {
    return createDisposableBucket(this, id, props);
  }
}
