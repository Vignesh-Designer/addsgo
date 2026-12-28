'use client';

import { useEffect, useState } from 'react';
import { api } from '../utils/api';

export default function SupportAttachment({ message, className }) {
  const [attachmentState, setAttachmentState] = useState({
    attachmentUrl: null,
    objectUrl: '',
    error: '',
  });

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    api.getSupportAttachment(message.attachment_url)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setAttachmentState({
          attachmentUrl: message.attachment_url,
          objectUrl: createdUrl,
          error: '',
        });
      })
      .catch((requestError) => {
        if (active) {
          setAttachmentState({
            attachmentUrl: message.attachment_url,
            objectUrl: '',
            error: requestError.message || 'Unable to load attachment',
          });
        }
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [message.attachment_url]);

  if (attachmentState.attachmentUrl !== message.attachment_url) {
    return <p className={className} role="status">Loading attachment…</p>;
  }
  if (attachmentState.error) return <p className={className} role="alert">{attachmentState.error}</p>;
  if (!attachmentState.objectUrl) return <p className={className} role="status">Loading attachment…</p>;

  if (message.attachment_mime?.startsWith('video/')) {
    return (
      <video
        className={className}
        src={attachmentState.objectUrl}
        controls
        preload="metadata"
        aria-label={message.attachment_name || 'Support video attachment'}
      />
    );
  }

  return (
    <a href={attachmentState.objectUrl} target="_blank" rel="noreferrer">
      <img
        className={className}
        src={attachmentState.objectUrl}
        alt={message.attachment_name || 'Support image attachment'}
        loading="lazy"
      />
    </a>
  );
}
