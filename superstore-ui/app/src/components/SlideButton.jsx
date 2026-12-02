// Pill with a yellow knob on the right; on hover/focus the yellow fills the pill.
// Use as="span" when it sits inside another clickable element.
export function SlideButton({ as: Tag = 'button', variant = 'dark', icon, children, className = '', ...rest }) {
  const props = Tag === 'button' ? { type: 'button', ...rest } : rest;
  return (
    <Tag className={`slide-btn slide-btn--${variant} ${className}`} {...props}>
      <span className="slide-btn__fill" aria-hidden="true" />
      <span className="slide-btn__label">{children}</span>
      <span className="slide-btn__icon" aria-hidden="true">{icon}</span>
    </Tag>
  );
}

export function ArrowIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function PlusMinusIcon({ open }) {
  return (
    <svg className={`plus-minus ${open ? 'is-open' : ''}`} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M5 12h14" />
      <path className="plus-minus__bar" d="M12 5v14" />
    </svg>
  );
}
