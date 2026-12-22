// api.js: small helpers shared by the components.

// Get a readable error message from a failed response.
// The backend sends errors as JSON like { "error": "Title cannot be empty" };
// if the body isn't JSON (e.g. nginx's 502 page) we fall back to the status code.
export async function readError(res) {
  try {
    const data = await res.json();
    return data.error || data.message || `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}
