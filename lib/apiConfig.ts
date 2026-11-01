/**
 * Dynamic API Base resolver for multi-device local network and localhost access.
 */
export function getApiBase(): string {
  if (typeof window !== "undefined") {
    // In browser: always use relative path so Next.js server proxies /api/* directly to backend.
    // This avoids CORS, Mixed-Content (HTTPS -> HTTP), and port 5000 firewall/tunnel issues on other laptops.
    return "";
  }
  return process.env.NEXT_PUBLIC_API_URL || process.env.BACKEND_URL || "http://127.0.0.1:5000";
}
