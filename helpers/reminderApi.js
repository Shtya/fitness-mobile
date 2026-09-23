import apiClient from './apiClient';

const reminderApi = {
  list(params = {}) {
    return apiClient.get('/reminders', { params });
  },

  get(id) {
    return apiClient.get(`/reminders/${id}`);
  },

  create(payload) {
    return apiClient.post('/reminders', payload);
  },

  update(id, payload) {
    return apiClient.put(`/reminders/${id}`, payload);
  },

  remove(id) {
    return apiClient.delete(`/reminders/${id}`);
  },

  toggle(id) {
    return apiClient.put(`/reminders/${id}/toggle`);
  },

  complete(id) {
    return apiClient.put(`/reminders/${id}/complete`);
  },

  snooze(id, minutes) {
    return apiClient.put(`/reminders/${id}/snooze`, { minutes });
  },

  getSettings() {
    return apiClient.get('/reminders/settings/user');
  },

  updateSettings(payload) {
    return apiClient.put('/reminders/settings/user', payload);
  },

  sendNow(body = {}) {
    return apiClient.post('/reminders/send-now', body);
  },

  getDue() {
    return apiClient.get('/reminders/due');
  },
};

export default reminderApi;
