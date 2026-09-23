import * as SecureStoreExpo from 'expo-secure-store';
import Logger from './logger';

const ACCESS_TOKEN_KEY = 'so7bafit_access_token';
const REFRESH_TOKEN_KEY = 'so7bafit_refresh_token';

const SecureStore = {
  async saveTokens(accessToken, refreshToken) {
    try {
      if (!accessToken || !refreshToken) {
        Logger.error('SecureStore.saveTokens failed', 'Missing accessToken or refreshToken');
        return false;
      }

      await SecureStoreExpo.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
      await SecureStoreExpo.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);

      return true;
    } catch (e) {
      Logger.error('SecureStore.saveTokens failed', e);
      return false;
    }
  },

  async getTokens() {
    try {
      const accessToken = await SecureStoreExpo.getItemAsync(ACCESS_TOKEN_KEY);
      const refreshToken = await SecureStoreExpo.getItemAsync(REFRESH_TOKEN_KEY);

      return {
        accessToken: accessToken || null,
        refreshToken: refreshToken || null,
      };
    } catch (e) {
      Logger.error('SecureStore.getTokens failed', e);
      return {
        accessToken: null,
        refreshToken: null,
      };
    }
  },

  async clearTokens() {
    try {
      await SecureStoreExpo.deleteItemAsync(ACCESS_TOKEN_KEY);
      await SecureStoreExpo.deleteItemAsync(REFRESH_TOKEN_KEY);
      return true;
    } catch (e) {
      Logger.error('SecureStore.clearTokens failed', e);
      return false;
    }
  },
};

export default SecureStore;