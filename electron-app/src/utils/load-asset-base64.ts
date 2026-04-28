/**
 * Load a local file as base64 data URL.
 * Works in Electron renderer via fetch on local file paths.
 */
export async function loadAssetAsBase64(relativePath: string): Promise<string> {
  try {
    const response = await fetch(relativePath)
    const blob = await response.blob()
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch {
    return ''
  }
}
