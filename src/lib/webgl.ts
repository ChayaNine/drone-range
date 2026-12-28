let supported: boolean | undefined
export function webglAvailable(): boolean {
  if (supported !== undefined) return supported
  if (typeof document === 'undefined') return false
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    supported = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { supported = false }
  return supported
}

