import React from 'react';
import AppIcon from './AppIcon';

export default function InlineAlert({ title, children }) {
  return <div className="inline-alert" role="note"><AppIcon name="info" size={24} /><div>{title && <strong>{title}</strong>}<div>{children}</div></div></div>;
}
