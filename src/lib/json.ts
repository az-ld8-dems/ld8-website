// Reading other services' JSON answers without trusting their shape.

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  return asObject(await response.json().catch(() => null));
}

export function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? { ...value } : {};
}
