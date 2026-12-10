#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { ApiStack } from '../lib/api-stack';
import {
  BOOK_LIBRARY_ENV,
  PROJECT_TAG,
  STACK_NAMES,
  resolveAllowedWebOrigins,
} from '../lib/config';
import { DataStack } from '../lib/data-stack';
import { WebStack } from '../lib/web-stack';

const app = new cdk.App();

cdk.Tags.of(app).add(PROJECT_TAG.key, PROJECT_TAG.value);

const allowedWebOrigins = resolveAllowedWebOrigins(app);

const dataStack = new DataStack(app, STACK_NAMES.data, {
  env: {
    account: BOOK_LIBRARY_ENV.account,
    region: 'eu-central-1',
  },
  allowedWebOrigins,
  description:
    'Book Library Data stack (eu-central-1): BooksTable DynamoDB table and private BookCoversBucket S3 storage.',
});

new ApiStack(app, STACK_NAMES.api, {
  env: {
    account: BOOK_LIBRARY_ENV.account,
    region: 'eu-central-1',
  },
  booksTable: dataStack.booksTable,
  bookCoversBucket: dataStack.bookCoversBucket,
  allowedWebOrigins,
  description:
    'Book Library API stack (eu-central-1): 7 endpoint Lambda functions and API Gateway REST API.',
});

new WebStack(app, STACK_NAMES.web, {
  env: {
    account: BOOK_LIBRARY_ENV.account,
    region: 'eu-central-1',
  },
  description:
    'Book Library Web stack (eu-central-1): Private S3 website bucket and CloudFront distribution.',
});
