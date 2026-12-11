import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  Book,
  ChatRequest,
  ChatResponse,
  CoverUploadLinkResponse,
  CoverUploadRequest,
  CoverViewLinkResponse,
  CreateBookInput,
  ListBooksQuery,
  UpdateBookInput,
} from '@book-library/shared';
import {
  BookApiError,
  createBook,
  deleteBook,
  getBook,
  getCoverViewUrl,
  listBooks,
  requestCoverUpload,
  sendChatMessage,
  updateBook,
  uploadCoverToUrl,
} from './booksApi_zalan';

export const bookKeys = {
  all: ['books'] as const,
  lists: () => [...bookKeys.all, 'list'] as const,
  list: (query?: ListBooksQuery) => [...bookKeys.lists(), query ?? {}] as const,
  details: () => [...bookKeys.all, 'detail'] as const,
  detail: (bookId: string) => [...bookKeys.details(), bookId] as const,
  covers: () => [...bookKeys.all, 'cover'] as const,
  cover: (bookId: string) => [...bookKeys.covers(), bookId] as const,
};

export function useBooks(query?: ListBooksQuery) {
  return useQuery<Book[], BookApiError>({
    queryKey: bookKeys.list(query),
    queryFn: async () => {
      const response = await listBooks(query);
      return response.books;
    },
  });
}

export function useBook(bookId: string, enabled = true) {
  return useQuery<Book, BookApiError>({
    queryKey: bookKeys.detail(bookId),
    enabled: enabled && Boolean(bookId),
    queryFn: async () => {
      const response = await getBook(bookId);
      return response.book;
    },
  });
}

export function useCoverViewUrl(bookId: string, enabled = true) {
  return useQuery<CoverViewLinkResponse, BookApiError>({
    queryKey: bookKeys.cover(bookId),
    enabled: enabled && Boolean(bookId),
    queryFn: () => getCoverViewUrl(bookId),
    retry: (failureCount, error) => error.statusCode !== 404 && failureCount < 1,
  });
}

export function useCreateBook() {
  const queryClient = useQueryClient();

  return useMutation<Book, BookApiError, CreateBookInput>({
    mutationFn: async (input) => {
      const response = await createBook(input);
      return response.book;
    },
    onSuccess: (createdBook) => {
      queryClient.setQueryData(bookKeys.detail(createdBook.bookId), createdBook);
      queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
    },
  });
}

export interface UpdateBookVariables {
  bookId: string;
  input: UpdateBookInput;
}

export function useUpdateBook() {
  const queryClient = useQueryClient();

  return useMutation<Book, BookApiError, UpdateBookVariables>({
    mutationFn: async ({ bookId, input }) => {
      const response = await updateBook(bookId, input);
      return response.book;
    },
    onSuccess: (updatedBook) => {
      queryClient.setQueryData(bookKeys.detail(updatedBook.bookId), updatedBook);
      queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
    },
  });
}

export function useDeleteBook() {
  const queryClient = useQueryClient();

  return useMutation<void, BookApiError, string>({
    mutationFn: (bookId) => deleteBook(bookId),
    onSuccess: (_data, bookId) => {
      queryClient.removeQueries({ queryKey: bookKeys.detail(bookId) });
      queryClient.removeQueries({ queryKey: bookKeys.cover(bookId) });
      queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
    },
  });
}

export interface UploadBookCoverVariables {
  bookId: string;
  file: Blob;
  metadata?: CoverUploadRequest;
}

export function useUploadBookCover() {
  const queryClient = useQueryClient();

  return useMutation<CoverUploadLinkResponse, BookApiError, UploadBookCoverVariables>({
    mutationFn: async ({ bookId, file, metadata }) => {
      const link = await requestCoverUpload(bookId, {
        contentType: metadata?.contentType ?? (file.type || undefined),
        size: metadata?.size ?? file.size,
      });
      await uploadCoverToUrl(link.uploadUrl, file);
      return link;
    },
    onSuccess: (_data, { bookId }) => {
      queryClient.invalidateQueries({ queryKey: bookKeys.detail(bookId) });
      queryClient.invalidateQueries({ queryKey: bookKeys.cover(bookId) });
      queryClient.invalidateQueries({ queryKey: bookKeys.lists() });
    },
  });
}

export function useSendChatMessage() {
  const queryClient = useQueryClient();

  return useMutation<ChatResponse, BookApiError, ChatRequest>({
    mutationFn: (input) => sendChatMessage(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bookKeys.all });
    },
  });
}
