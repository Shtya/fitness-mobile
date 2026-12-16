import { createLiveSocket } from './liveSocket';

export const notificationSocket = createLiveSocket('Notifications', '/notifications');
