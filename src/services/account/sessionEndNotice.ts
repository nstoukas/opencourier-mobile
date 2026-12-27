// Spec 0051 (AC-9): why a session ended, when the server said so (or this phone can't read its login). `endExpiredSession` puts it into words.

export type SessionEndNotice = {
  // 'unreadable' comes from the phone, not the server: it can't unlock the saved login (spec 0118, AC-8).
  kind: 'deactivated' | 'credentials' | 'signedOut' | 'unreadable';
  message: string | null;
};

// The backend's error answer is { error: true, result: [{ code, message, statusCode }] }.
export const errorCodeOf = (
  error: unknown,
): { code: string | undefined; message: string | undefined } => {
  const result = (error as { response?: { data?: { result?: unknown } } })
    ?.response?.data?.result;
  const first = Array.isArray(result) ? result[0] : undefined;
  return {
    code: typeof first?.code === 'string' ? first.code : undefined,
    message: typeof first?.message === 'string' ? first.message : undefined,
  };
};

// AC-9: the notice for a refused request, or null when the code is not one of these three.
export const noticeForRefusal = (error: unknown): SessionEndNotice | null => {
  const { code, message } = errorCodeOf(error);
  if (code === 'ACCOUNT_DEACTIVATED') {
    return { kind: 'deactivated', message: message ?? null };
  }
  if (code === 'CREDENTIALS_CHANGED') {
    return { kind: 'credentials', message: null };
  }
  // Spec 0117 (AC-9): signed out from another phone of the rider's.
  if (code === 'SIGNED_OUT') {
    return { kind: 'signedOut', message: null };
  }
  return null;
};
