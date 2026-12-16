import apiClient from './apiClient';

let pending = null;

/** Unread counts of the signed-in user. Callers asking at the same moment share one request. */
export function fetchChatUnread() {
  pending ??= apiClient
    .get('/chat/unread', { silentErrors: true })
    .then(res => res?.data?.data ?? res?.data ?? {})
    .finally(() => {
      pending = null;
    });
  return pending;
}
