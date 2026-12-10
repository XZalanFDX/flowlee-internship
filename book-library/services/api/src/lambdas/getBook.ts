import { handleGetBook } from '../handlers/books';
import { decodeBookId, withErrorHandling } from '../http';

export const handler = withErrorHandling(async (event) => {
  const bookId = decodeBookId(event.pathParameters?.bookId);
  return handleGetBook(bookId, event);
});
