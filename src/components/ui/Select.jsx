import React, { forwardRef } from 'react';

/** Shared native select: keeps browser keyboard, form and accessibility behavior. */
const Select = forwardRef(function Select({ className = '', multiple, size, ...props }, ref) {
  const list = multiple || size > 1;
  return <select ref={ref} className={`ui-select${list ? ' ui-select--list' : ''} ${className}`} multiple={multiple} size={size} {...props} />;
});
export default Select;
