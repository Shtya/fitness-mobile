import apiClient from './apiClient';

const notificationApi = {
  getNotifications(params = {}) {
    return apiClient.get('/notifications', { params });
  },

  getUnreadCount() {
    return apiClient.get('/notifications/unread-count');
  },

  markRead(id) {
    return apiClient.patch(`/notifications/${id}/read`);
  },

  markAllRead() {
    return apiClient.patch('/notifications/read-all');
  },

  registerToken(token) {
    return apiClient.post('/notifications/register-token', { token });
  },

  unregisterToken(token) {
    return apiClient.delete('/notifications/register-token', {
      data: { token },
    });
  },
};

export default notificationApi;