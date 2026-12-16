import { createLiveSocket } from './liveSocket';

/** One for the whole app: the server counts a person online by their connections. */
export const chatSocket = createLiveSocket('Chat');
