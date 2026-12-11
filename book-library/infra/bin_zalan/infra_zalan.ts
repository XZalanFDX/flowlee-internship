#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { AgentStack } from '../lib_zalan/agent-stack_zalan';
import { ApiStack } from '../lib_zalan/api-stack_zalan';
import {
  BOOK_LIBRARY_ENV,
  PROJECT_TAG,
  STACK_NAMES,
  resolveAllowedWebOrigins,
} from '../lib_zalan/config_zalan';
import { DataStack } from '../lib_zalan/data-stack_zalan';
import { WebStack } from '../lib_zalan/web-stack_zalan';

const app = new cdk.App();

cdk.Tags.of(app).add(PROJECT_TAG.key, PROJECT_TAG.value);

const allowedWebOrigins = resolveAllowedWebOrigins(app);

const dataStack = new DataStack(app, STACK_NAMES.data, {
  env: BOOK_LIBRARY_ENV,
  allowedWebOrigins,
  description:
    'Book Library Data stack (eu-central-1): BooksTable DynamoDB table and private BookCoversBucket S3 storage.',
});

const apiStack = new ApiStack(app, STACK_NAMES.api, {
  env: BOOK_LIBRARY_ENV,
  booksTable: dataStack.booksTable,
  bookCoversBucket: dataStack.bookCoversBucket,
  allowedWebOrigins,
  description:
    'Book Library API stack (eu-central-1): 7 endpoint Lambda functions and API Gateway REST API.',
});

new WebStack(app, STACK_NAMES.web, {
  env: BOOK_LIBRARY_ENV,
  description:
    'Book Library Web stack (eu-central-1): Private S3 website bucket and CloudFront distribution.',
});

new AgentStack(app, STACK_NAMES.agent, {
  env: BOOK_LIBRARY_ENV,
  booksApi: apiStack.booksApi,
  booksApiKey: apiStack.booksApiKey,
  allowedWebOrigins,
  description:
    'Book Library Agent stack (eu-central-1): Conversations DynamoDB table, Python Strands Lambda, and POST /chat endpoint.',
});
