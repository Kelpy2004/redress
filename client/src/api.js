const unreachable = 'The server could not be reached. Check your connection and try again.'

export async function api(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch('/api' + path, {
      method,
      signal,
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(unreachable)
  }
  if (response.status === 204) return null
  // The API always answers in JSON; anything else came from a proxy with no API behind it.
  const result = await response.json().catch(() => {
    throw new Error(unreachable)
  })
  if (!response.ok) {
    throw Object.assign(new Error(result.error?.message || 'Request failed.'), {
      status: response.status,
      fields: result.error?.details,
    })
  }
  return result
}
