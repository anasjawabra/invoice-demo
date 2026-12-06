import React from 'react';

// One surface for list tools, table and pagination on every list page.
export default function ListPanel({ as: Tag = 'div', className = '', children, ...props }) {
  return <Tag className={`card card-pad list-panel ${className}`.trim()} {...props}>{children}</Tag>;
}
