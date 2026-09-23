import apiClient from './apiClient';

// ── Accounts ──────────────────────────────────────────────────────────────────
export async function listAccounts() {
  const { data } = await apiClient.get('/whatsapp/accounts');
  return Array.isArray(data) ? data : [];
}

export async function createAccount(label) {
  const { data } = await apiClient.post('/whatsapp/accounts', { label });
  return data;
}

export async function getQr(accountId) {
  const { data } = await apiClient.get(`/whatsapp/accounts/${accountId}/qr`);
  return data;
}

export async function connectAccount(accountId, phoneNumber) {
  const { data } = await apiClient.post(
    `/whatsapp/accounts/${accountId}/connect`,
    phoneNumber ? { phoneNumber } : {},
  );
  return data;
}

export async function disconnectAccount(accountId) {
  const { data } = await apiClient.post(`/whatsapp/accounts/${accountId}/disconnect`);
  return data;
}

export async function logoutAccount(accountId) {
  const { data } = await apiClient.post(`/whatsapp/accounts/${accountId}/logout`);
  return data;
}

export async function syncChats(accountId) {
  const { data } = await apiClient.post(`/whatsapp/accounts/${accountId}/sync/chats`);
  return data;
}

export async function syncContacts(accountId) {
  const { data } = await apiClient.post(`/whatsapp/accounts/${accountId}/sync/contacts`);
  return data;
}

export async function deleteAccount(accountId) {
  const { data } = await apiClient.delete(`/whatsapp/accounts/${accountId}`);
  return data;
}

export async function resetData(accountId) {
  const { data } = await apiClient.post(`/whatsapp/accounts/${accountId}/reset-data`);
  return data;
}

// ── Conversations / messages ──────────────────────────────────────────────────
export async function listConversations(accountId, params = {}) {
  const { data } = await apiClient.get(`/whatsapp/accounts/${accountId}/conversations`, {
    params: {
      page: params.page || 1,
      limit: params.limit || 50,
      search: params.search || undefined,
      filter: params.filter && params.filter !== 'all' ? params.filter : undefined,
    },
  });
  return data;
}

export async function listMessages(conversationId, { before, limit = 30 } = {}) {
  const { data } = await apiClient.get(`/whatsapp/conversations/${conversationId}/messages`, {
    params: { before: before || undefined, limit },
  });
  return Array.isArray(data) ? data : [];
}

export async function sendMessage(conversationId, body) {
  const payload = typeof body === 'string' ? { type: 'text', text: body } : body;
  const { data } = await apiClient.post(
    `/whatsapp/conversations/${conversationId}/messages`,
    payload,
  );
  return data;
}

export async function markRead(conversationId) {
  const { data } = await apiClient.post(`/whatsapp/conversations/${conversationId}/read`);
  return data;
}

export async function syncLatest(conversationId, limit = 30) {
  const { data } = await apiClient.post(
    `/whatsapp/conversations/${conversationId}/sync/latest`,
    null,
    { params: { limit }, timeout: 90000 },
  );
  return data;
}

export async function setConversationFavorite(conversationId, favorite) {
  const { data } = await apiClient.put(`/whatsapp/conversations/${conversationId}/favorite`, {
    favorite,
  });
  return data;
}

// ── Statuses / logs ───────────────────────────────────────────────────────────
export async function listStatuses(accountId) {
  const { data } = await apiClient.get(`/whatsapp/accounts/${accountId}/statuses`);
  return Array.isArray(data) ? data : [];
}

export async function listLogs(accountId) {
  const { data } = await apiClient.get(`/whatsapp/accounts/${accountId}/logs`);
  return Array.isArray(data) ? data : [];
}

// ── Privacy ───────────────────────────────────────────────────────────────────
export async function getPrivacy(accountId) {
  const { data } = await apiClient.get(`/whatsapp/accounts/${accountId}/privacy`);
  return data;
}

export async function putPrivacy(accountId, body) {
  const { data } = await apiClient.put(`/whatsapp/accounts/${accountId}/privacy`, body);
  return data;
}

// ── AI reply settings ─────────────────────────────────────────────────────────
export async function getAiSettings(accountId) {
  const { data } = await apiClient.get(`/whatsapp/accounts/${accountId}/ai/settings`);
  return data;
}

export async function putAiSettings(accountId, body) {
  const { data } = await apiClient.put(`/whatsapp/accounts/${accountId}/ai/settings`, body);
  return data;
}

export default {
  listAccounts,
  createAccount,
  getQr,
  connectAccount,
  disconnectAccount,
  logoutAccount,
  syncChats,
  syncContacts,
  deleteAccount,
  resetData,
  listConversations,
  listMessages,
  sendMessage,
  markRead,
  syncLatest,
  setConversationFavorite,
  listStatuses,
  listLogs,
  getPrivacy,
  putPrivacy,
  getAiSettings,
  putAiSettings,
};
