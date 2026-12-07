# Finance login design in IIM

Copied Finance's `login-bg.png` and `pages/AccountLogin.css` unchanged, extracted its login base styles from `index.css`, and adapted the public header/background/hero/footer from `AccountLogin.jsx` into `src/finance/components/PublicLoginShell.jsx`. Source paths and hashes are recorded in `src/finance/login-source-manifest.json`.

The public shell uses IIM's identity and existing language/theme state. `src/pages/Login.jsx` retains its current authentication form, state, handlers, CAPTCHA, activation, password reset, OTP, TOTP, enrollment and recovery-code flow. Existing input IDs, validation attributes, action conditions and request bodies were preserved. Scoped CSS removes the previous split-page styling and binds the form to Finance's layout.

Verification:

- The before/after source comparison found identical authentication hooks, function bodies, event handlers and non-presentation control attributes.
- Fifteen browser checks passed, including a real sign-in using the existing demo account. No browser exceptions were observed.
- Arabic/light and English/dark layouts were reviewed at desktop and phone sizes; additional widths were 320, 768 and 1024 pixels. No horizontal page overflow was observed.
- Activation, recovery, reset, OTP, TOTP and authenticator enrollment layouts were reviewed. Challenge/recovery responses were mocked in isolated browser sessions, so no real recovery email was sent, no real password changed and no authenticator was enrolled.
- Automated accessibility checks passed for seven page/theme/state cases. The nine header tests and production frontend build passed.

Evidence and final screenshots: `.test-build/finance-login-20261207/` (Git ignored). Finance source files and IIM authentication services were not edited. Existing unrelated workspace changes were retained.
