// Request deadlines are optional; normal long-running clients keep their existing behavior.
const TLS_CODES = /UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_VERIFY_LE|UNABLE_TO_GET_ISSUER_CERT(?:_LOCALLY)?|SELF_SIGNED_CERT_IN_CHAIN|DEPTH_ZERO_SELF_SIGNED_CERT|CERT_HAS_EXPIRED|CERT_NOT_YET_VALID|ERR_TLS_CERT_ALTNAME_INVALID/i;
export function isTlsFailure(error) {
  if (typeof error === "string") return TLS_CODES.test(error);
  for (let e = error, i = 0; e && i < 5; e = e.cause, i++) {
    if (TLS_CODES.test(String(e.code || "") + " " + String(e.message || ""))) return true;
  }
  return false;
}
export function requestBudgetSignal(signal, raw) {
  if (!raw || !/^\d+$/.test(raw)) return signal;
  const ms = Number(raw);
  if (!Number.isSafeInteger(ms) || ms < 1) return signal;
  const deadline = AbortSignal.timeout(Math.min(ms, 120000));
  return signal ? AbortSignal.any([signal, deadline]) : deadline;
}
export function abortStatus(signal) {
  return signal?.reason?.name === "TimeoutError" ? 504 : 499;
}
