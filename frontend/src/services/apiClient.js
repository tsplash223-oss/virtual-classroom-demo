const API_BASE_URL = (
  import.meta.env.VITE_API_URL || ""
).replace(/\/$/, "");

export async function apiRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      "Backend is not running. Start the backend with npm run dev, then try again."
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(data?.error || "The backend request failed.");
    error.status = response.status;
    throw error;
  }

  return data;
}

export function isLocalModeResponse(data) {
  return data?.mode === "local" && data?.databaseConnected === false;
}

export async function getBackendHealth() {
  return apiRequest("/health");
}

export { API_BASE_URL };
