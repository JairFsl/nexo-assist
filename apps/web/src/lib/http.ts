/** Body of a JSON response, or null when the server answered something else (an HTML error page, a proxy). */
export async function readJson<T>(response: Response): Promise<T | null> {
  if (!response.headers.get('content-type')?.includes('application/json')) return null
  return (await response.json()) as T
}
