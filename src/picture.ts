export const MAX_PICTURE_BYTES = 128 * 1024

const toJpeg = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("This picture couldn’t be converted.")), "image/jpeg", quality))

/** Crops any photo to a centred square and compresses it until it fits in 128 KB. The server checks both again. */
export async function preparePicture(file: File): Promise<Blob> {
  let source: ImageBitmap
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    throw new Error("This file couldn’t be opened as a picture. Please use a JPG, PNG or WebP.")
  }
  const side = Math.min(source.width, source.height)
  try {
    for (const target of [1000, 800, 600, 400]) {
      const size = Math.min(side, target)
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = size
      const context = canvas.getContext("2d")!
      context.fillStyle = "#fff" // JPEG has no transparency
      context.fillRect(0, 0, size, size)
      context.imageSmoothingQuality = "high"
      context.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, size, size)
      for (const quality of [0.88, 0.8, 0.7, 0.6]) {
        const blob = await toJpeg(canvas, quality)
        if (blob.size <= MAX_PICTURE_BYTES) return blob
      }
    }
  } finally {
    source.close()
  }
  throw new Error("This picture couldn’t be made small enough. Please try another one.")
}

export const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve((reader.result as string).split(",")[1])
  reader.onerror = () => reject(new Error("This picture couldn’t be read."))
  reader.readAsDataURL(blob)
})
