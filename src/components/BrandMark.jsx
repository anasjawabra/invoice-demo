import React from 'react';

/** Official NHCI artwork, with the supplied white variant for dark surfaces. */
export default function BrandMark({ className = '' }) {
  return (
    <span className={`nhci-brand ${className}`} role="img" aria-label="NHCI">
      <img className="nhci-brand__light" src="/branding/nhci-green.svg" alt="" width="142" height="75" />
      <img className="nhci-brand__dark" src="/branding/nhci-white.svg" alt="" width="142" height="75" />
    </span>
  );
}
