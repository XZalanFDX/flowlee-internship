import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  BOOK_LIMITS,
  BOOK_STATUSES,
  validateBook,
  type Book,
  type BookStatus,
  type CreateBookInput,
  type FieldError,
  type UpdateBookInput,
} from '@book-library/shared';
import {
  useCoverViewUrl,
  useCreateBook,
  useDeleteBook,
  useUpdateBook,
  useUploadBookCover,
} from '../api/bookQueries';
import { en } from '../i18n/en';
import { Button } from './ui/Button';
import { FormField } from './ui/FormField';
import { Modal } from './ui/Modal';

type BookFormField = 'title' | 'author' | 'status' | 'notes';

const ALLOWED_COVER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_COVER_BYTES = 2 * 1024 * 1024;

interface BookFormModalProps {
  book: Book | null;
  onClose: () => void;
}

function getFieldError(
  fieldErrors: FieldError[],
  field: BookFormField
): string | undefined {
  return fieldErrors.find((item) => item.field === field)?.message;
}

function validateCoverFile(file: File): string | null {
  if (!ALLOWED_COVER_MIME_TYPES.has(file.type)) {
    return en.bookForm.coverInvalidType;
  }
  if (file.size > MAX_COVER_BYTES) {
    return en.bookForm.coverTooLarge;
  }
  return null;
}

export function BookFormModal({ book, onClose }: BookFormModalProps) {
  const [persistedBook, setPersistedBook] = useState<Book | null>(book);
  const isEditing = persistedBook !== null;

  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [status, setStatus] = useState<BookStatus>(
    book?.status ?? BOOK_LIMITS.defaultStatus
  );
  const [notes, setNotes] = useState(book?.notes ?? '');
  const [touched, setTouched] = useState<Partial<Record<BookFormField, boolean>>>(
    {}
  );
  const [submitted, setSubmitted] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedCoverFile, setSelectedCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [existingCoverFailedUrl, setExistingCoverFailedUrl] = useState<
    string | null
  >(null);

  const createBookMutation = useCreateBook();
  const updateBookMutation = useUpdateBook();
  const deleteBookMutation = useDeleteBook();
  const uploadCoverMutation = useUploadBookCover();

  const existingCoverQuery = useCoverViewUrl(
    persistedBook?.bookId ?? '',
    Boolean(persistedBook?.coverKey) && !coverPreviewUrl
  );

  const isSavingBook =
    createBookMutation.isPending || updateBookMutation.isPending;
  const isUploadingCover = uploadCoverMutation.isPending;
  const isDeleting = deleteBookMutation.isPending;
  const isBusy = isSavingBook || isUploadingCover || isDeleting;

  useEffect(() => {
    if (!selectedCoverFile) {
      setCoverPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedCoverFile);
    setCoverPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedCoverFile]);

  const draftInput: CreateBookInput = {
    title,
    author,
    status,
    notes: isEditing ? notes : notes || undefined,
  };

  const clientValidation = validateBook(draftInput);

  const activeMutationError =
    createBookMutation.error ??
    updateBookMutation.error ??
    uploadCoverMutation.error ??
    deleteBookMutation.error ??
    null;

  const backendFieldErrors = activeMutationError?.fieldErrors ?? [];

  const markTouched = (field: BookFormField) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const resetMutationErrors = () => {
    if (createBookMutation.error) createBookMutation.reset();
    if (updateBookMutation.error) updateBookMutation.reset();
    if (uploadCoverMutation.error) uploadCoverMutation.reset();
    if (deleteBookMutation.error) deleteBookMutation.reset();
  };

  const resolveFieldError = (field: BookFormField): string | undefined => {
    const backendError = getFieldError(backendFieldErrors, field);
    if (backendError) {
      return backendError;
    }
    if (touched[field] || submitted) {
      return getFieldError(clientValidation.fieldErrors, field);
    }
    return undefined;
  };

  const titleError = resolveFieldError('title');
  const authorError = resolveFieldError('author');
  const statusError = resolveFieldError('status');
  const notesError = resolveFieldError('notes');

  const handleCoverChange = (event: ChangeEvent<HTMLInputElement>) => {
    resetMutationErrors();
    const file = event.target.files?.[0] ?? null;

    if (!file) {
      setSelectedCoverFile(null);
      setCoverError(null);
      return;
    }

    const validationMessage = validateCoverFile(file);
    if (validationMessage) {
      setSelectedCoverFile(null);
      setCoverError(validationMessage);
      return;
    }

    setCoverError(null);
    setSelectedCoverFile(file);
  };

  const handleClearCover = () => {
    setSelectedCoverFile(null);
    setCoverError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) {
      return;
    }

    setSubmitted(true);
    setConfirmingDelete(false);
    resetMutationErrors();

    if (!clientValidation.isValid || coverError) {
      return;
    }

    try {
      let savedBook: Book;

      if (persistedBook) {
        const updateInput: UpdateBookInput = {
          title,
          author,
          status,
          notes,
          coverKey: persistedBook.coverKey,
        };
        savedBook = await updateBookMutation.mutateAsync({
          bookId: persistedBook.bookId,
          input: updateInput,
        });
      } else {
        savedBook = await createBookMutation.mutateAsync({
          title,
          author,
          status,
          notes: notes.trim() ? notes : undefined,
        });
        setPersistedBook(savedBook);
      }

      if (selectedCoverFile) {
        await uploadCoverMutation.mutateAsync({
          bookId: savedBook.bookId,
          file: selectedCoverFile,
        });
      }

      onClose();
    } catch {
      // Mutation hooks expose the error on activeMutationError.
    }
  };

  const handleConfirmDelete = async () => {
    if (!persistedBook || isBusy) {
      return;
    }
    resetMutationErrors();
    try {
      await deleteBookMutation.mutateAsync(persistedBook.bookId);
      onClose();
    } catch {
      // Mutation hook exposes the error on activeMutationError.
    }
  };

  const existingCoverUrl = existingCoverQuery.data?.viewUrl;
  const activePreviewUrl =
    coverPreviewUrl ??
    (existingCoverUrl &&
    !existingCoverQuery.isError &&
    existingCoverFailedUrl !== existingCoverUrl
      ? existingCoverUrl
      : null);

  let submitLabel: string = en.bookForm.saveButton;
  if (isUploadingCover) {
    submitLabel = en.bookForm.uploadingCoverButton;
  } else if (isSavingBook) {
    submitLabel = en.bookForm.savingButton;
  }

  return (
    <Modal
      title={isEditing ? en.bookForm.editTitle : en.bookForm.createTitle}
      titleId="book-form-modal-title"
      closeAriaLabel={en.bookForm.closeAriaLabel}
      isBusy={isBusy}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {activeMutationError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
          >
            <p className="font-medium">
              {activeMutationError.statusCode > 0
                ? `(${activeMutationError.statusCode}) ${activeMutationError.message}`
                : activeMutationError.message}
            </p>
            {activeMutationError.errors?.length &&
            backendFieldErrors.length === 0 ? (
              <ul className="mt-1 list-disc pl-5">
                {activeMutationError.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            ) : null}
          </div>
        )}

        <FormField
          htmlFor="book-title"
          label={en.bookForm.titleLabel}
          hint={en.bookForm.charCount(title.length, BOOK_LIMITS.titleMax)}
          error={titleError}
          errorId="book-title-error"
        >
          <input
            id="book-title"
            type="text"
            value={title}
            disabled={isBusy}
            onChange={(event) => {
              setTitle(event.target.value);
              markTouched('title');
              resetMutationErrors();
            }}
            onBlur={() => markTouched('title')}
            placeholder={en.bookForm.titlePlaceholder}
            aria-invalid={Boolean(titleError)}
            aria-describedby={titleError ? 'book-title-error' : undefined}
            className={`min-h-11 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:bg-slate-100 ${
              titleError
                ? 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500'
                : 'border-slate-300 focus-visible:border-indigo-600 focus-visible:ring-indigo-600'
            }`}
          />
        </FormField>

        <FormField
          htmlFor="book-author"
          label={en.bookForm.authorLabel}
          hint={en.bookForm.charCount(author.length, BOOK_LIMITS.authorMax)}
          error={authorError}
          errorId="book-author-error"
        >
          <input
            id="book-author"
            type="text"
            value={author}
            disabled={isBusy}
            onChange={(event) => {
              setAuthor(event.target.value);
              markTouched('author');
              resetMutationErrors();
            }}
            onBlur={() => markTouched('author')}
            placeholder={en.bookForm.authorPlaceholder}
            aria-invalid={Boolean(authorError)}
            aria-describedby={authorError ? 'book-author-error' : undefined}
            className={`min-h-11 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:bg-slate-100 ${
              authorError
                ? 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500'
                : 'border-slate-300 focus-visible:border-indigo-600 focus-visible:ring-indigo-600'
            }`}
          />
        </FormField>

        <FormField
          htmlFor="book-status"
          label={en.bookForm.statusLabel}
          error={statusError}
          errorId="book-status-error"
        >
          <select
            id="book-status"
            value={status}
            disabled={isBusy}
            onChange={(event) => {
              setStatus(event.target.value as BookStatus);
              markTouched('status');
              resetMutationErrors();
            }}
            onBlur={() => markTouched('status')}
            aria-invalid={Boolean(statusError)}
            aria-describedby={statusError ? 'book-status-error' : undefined}
            className={`min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:bg-slate-100 ${
              statusError
                ? 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500'
                : 'border-slate-300 focus-visible:border-indigo-600 focus-visible:ring-indigo-600'
            }`}
          >
            {BOOK_STATUSES.map((value) => (
              <option key={value} value={value}>
                {en.statuses[value]}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          htmlFor="book-notes"
          label={en.bookForm.notesLabel}
          hint={en.bookForm.charCount(notes.length, BOOK_LIMITS.notesMax)}
          error={notesError}
          errorId="book-notes-error"
        >
          <textarea
            id="book-notes"
            rows={3}
            value={notes}
            disabled={isBusy}
            onChange={(event) => {
              setNotes(event.target.value);
              markTouched('notes');
              resetMutationErrors();
            }}
            onBlur={() => markTouched('notes')}
            placeholder={en.bookForm.notesPlaceholder}
            aria-invalid={Boolean(notesError)}
            aria-describedby={notesError ? 'book-notes-error' : undefined}
            className={`min-h-11 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:bg-slate-100 ${
              notesError
                ? 'border-rose-500 focus-visible:border-rose-600 focus-visible:ring-rose-500'
                : 'border-slate-300 focus-visible:border-indigo-600 focus-visible:ring-indigo-600'
            }`}
          />
        </FormField>

        <FormField
          htmlFor="book-cover"
          label={en.bookForm.coverLabel}
          hint={en.bookForm.coverHelp}
          error={coverError ?? undefined}
          errorId="book-cover-error"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            {activePreviewUrl && (
              <div className="h-24 w-18 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                <img
                  src={activePreviewUrl}
                  alt={en.bookForm.coverPreviewAlt}
                  className="h-full w-full object-cover"
                  onError={() => {
                    if (!coverPreviewUrl && existingCoverUrl) {
                      setExistingCoverFailedUrl(existingCoverUrl);
                    }
                  }}
                />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-2">
              <input
                ref={fileInputRef}
                id="book-cover"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={isBusy}
                onChange={handleCoverChange}
                aria-invalid={Boolean(coverError)}
                aria-describedby={coverError ? 'book-cover-error' : undefined}
                className="block min-h-11 w-full rounded-lg border border-slate-300 bg-white p-1 text-sm text-slate-700 file:mr-3 file:min-h-9 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 disabled:opacity-50"
              />

              {(selectedCoverFile || coverError) && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={handleClearCover}
                >
                  {en.bookForm.coverClearSelection}
                </Button>
              )}
            </div>
          </div>
        </FormField>

        {isEditing && confirmingDelete && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4"
          >
            <p className="text-sm font-semibold text-rose-900">
              {en.bookForm.deleteConfirmQuestion}
            </p>
            <p className="mt-1 text-xs text-rose-800">
              {en.bookForm.deleteConfirmDetail}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="danger"
                disabled={isBusy}
                onClick={handleConfirmDelete}
              >
                {isDeleting
                  ? en.bookForm.deletingButton
                  : en.bookForm.confirmDeleteButton}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBusy}
                onClick={() => setConfirmingDelete(false)}
              >
                {en.bookForm.keepBookButton}
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {isEditing && !confirmingDelete && (
              <Button
                variant="dangerOutline"
                disabled={isBusy}
                onClick={() => {
                  resetMutationErrors();
                  setConfirmingDelete(true);
                }}
                className="w-full sm:w-auto"
              >
                {en.bookForm.deleteButton}
              </Button>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              {en.bookForm.cancelButton}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isBusy}
              className="w-full sm:w-auto"
            >
              {submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
