import { handleCreateBook } from '../handlers_zalan/books_zalan';
import { withErrorHandling } from '../http_zalan';

export const handler = withErrorHandling(async (event) =>
  handleCreateBook(event)
);
