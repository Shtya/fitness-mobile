const KIND = { image: ['📷', 'chat.preview.photo'], video: ['🎬', 'chat.preview.video'], file: ['📎', 'chat.preview.file'], voice: ['🎤', 'chat.preview.voice'] };

/** One line that says what a message is, for the list and the notices. */
export function messagePreview(message, t) {
  if (!message) return '';
  const kind = KIND[message.messageType];
  return kind ? `${kind[0]} ${message.content || t(kind[1])}` : message.content || '';
}
