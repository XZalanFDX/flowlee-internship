import { handleListBooks } from '../handlers/books';
import { withErrorHandling } from '../http';

export const handler = withErrorHandling(async (event) =>
  handleListBooks(event)
);
