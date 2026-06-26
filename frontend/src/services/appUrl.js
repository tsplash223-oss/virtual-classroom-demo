export function createPlatformClassLink(classId) {
  const configuredUrl = String(
    import.meta.env.VITE_APP_URL || window.location.origin
  ).trim().replace(/\/$/, "");
  return `${configuredUrl}/class/${encodeURIComponent(classId)}`;
}
