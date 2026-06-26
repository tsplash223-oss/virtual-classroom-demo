import { API_BASE_URL } from "./apiClient";

export async function sendGmailTestEmail(to) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/api/email/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to }),
    });
  } catch {
    throw new Error("Unable to reach the email backend.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const details = data?.details;
    throw new Error(
      typeof details === "string"
        ? details
        : details
          ? JSON.stringify(details)
          : data?.error || "Email failed"
    );
  }

  return data;
}
