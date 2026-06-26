const RETRY_DELAYS_MS = [0, 500, 1000];

function wait(delayMs) {
  return new Promise((resolve) => window.setTimeout(resolve, delayMs));
}

export async function runTranslationWithRetry(operation, waitForDelay = wait) {
  let lastError;

  for (const delayMs of RETRY_DELAYS_MS) {
    if (delayMs > 0) await waitForDelay(delayMs);

    try {
      return await operation();
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

export { RETRY_DELAYS_MS };

