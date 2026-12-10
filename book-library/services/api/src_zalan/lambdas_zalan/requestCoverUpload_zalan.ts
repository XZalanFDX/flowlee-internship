import { handleRequestCoverUpload } from '../handlers_zalan/books_zalan';
import { decodeBookId, withErrorHandling } from '../http_zalan';

export const handler = withErrorHandling(async (event) => {
  const bookId = decodeBookId(event.pathParameters?.bookId);
  return handleRequestCoverUpload(bookId, event);
});
