/**
 * Reads a QR code from a video frame.
 *
 * The browser's own reader where there is one (Android), and a small library
 * where there is not (iPhone, desktop).
 */
export async function createQrReader() {
  if (await hasNativeReader()) {
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
    return async (video) => (await detector.detect(video))[0]?.rawValue || ''
  }
  const { default: jsQR } = await import('jsqr')
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  return async (video) => {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    context.drawImage(video, 0, 0)
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
    return jsQR(data, width, height)?.data || ''
  }
}

async function hasNativeReader() {
  try {
    return (await window.BarcodeDetector?.getSupportedFormats())?.includes('qr_code') === true
  } catch {
    return false
  }
}
