import { setupWorker } from 'msw/browser';
import { handlers } from './handlers_zalan';

export const worker = setupWorker(...handlers);
