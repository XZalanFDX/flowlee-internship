import { handleCreateBook } from '../handlers/books';
import { withErrorHandling } from '../http';

export const handler = withErrorHandling(async (event) =>
  handleCreateBook(event)
);
