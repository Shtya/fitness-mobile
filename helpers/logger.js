import ENV from './env';

const Logger = {
  info: (...args) => {
    if (ENV.IS_DEV) console.info('[So7baFit INFO]', ...args);
  },

  warn: (...args) => {
    if (ENV.IS_DEV) console.warn('[So7baFit WARN]', ...args);
  },

  error: (...args) => {
    // Keep a single breadcrumb in release for adb triage; never dump response bodies here.
    if (ENV.IS_DEV) {
      console.error('[So7baFit ERROR]', ...args);
    } else {
      const first = args[0];
      console.error('[So7baFit ERROR]', typeof first === 'string' ? first : 'error');
    }
  },
};

export default Logger;
