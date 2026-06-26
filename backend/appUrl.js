function configuredAppUrl() {
  const rawUrl = String(process.env.APP_URL || "http://localhost:5173").trim();
  let url;

  try {
    url = new URL(rawUrl);
  } catch {
    const error = new Error("APP_URL must be a valid http or https URL.");
    error.status = 500;
    throw error;
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    const error = new Error("APP_URL must use http or https.");
    error.status = 500;
    throw error;
  }

  return url.toString().replace(/\/$/, "");
}

export function createPlatformClassLink(classId) {
  const normalizedClassId = String(classId ?? "").trim();
  if (!normalizedClassId) {
    const error = new Error("classId is required to create a platform class link.");
    error.status = 400;
    throw error;
  }

  return `${configuredAppUrl()}/class/${encodeURIComponent(normalizedClassId)}`;
}
