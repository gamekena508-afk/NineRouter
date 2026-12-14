"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "9router-email-privacy-masked";
const EmailPrivacyContext = createContext(null);
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export function maskEmails(value, masked) {
  if (!masked || typeof value !== "string") return value;
  return value.replace(EMAIL_PATTERN, "••••••••");
}

export function EmailPrivacyProvider({ children }) {
  const [masked, setMasked] = useState(true);

  useEffect(() => {
    try {
      setMasked(window.localStorage.getItem(STORAGE_KEY) !== "false");
    } catch {
      setMasked(true);
    }
  }, []);

  const toggleMasked = useCallback(() => {
    setMasked((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Keep the in-memory preference if storage is unavailable.
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ masked, toggleMasked }), [masked, toggleMasked]);
  return <EmailPrivacyContext.Provider value={value}>{children}</EmailPrivacyContext.Provider>;
}

export function useEmailPrivacy() {
  const context = useContext(EmailPrivacyContext);
  if (!context) throw new Error("useEmailPrivacy must be used within EmailPrivacyProvider");
  return context;
}
