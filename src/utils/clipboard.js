/**
 * Copy text to the system clipboard with graceful fallback and structured status.
 *
 * @param {string} text
 * @returns {Promise<{ ok: boolean, error?: string }>}
 */
export async function copyToClipboard(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return { ok: false, error: 'Nothing available to copy.' };
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
  } catch {
    // Fall through to legacy execCommand fallback when Clipboard API is blocked.
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const succeeded = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (succeeded) {
        return { ok: true };
      }
    }
  } catch {
    // Ignore fallback error and return structured failure below.
  }

  return {
    ok: false,
    error: 'Clipboard access was unavailable. Please copy the text manually.',
  };
}
