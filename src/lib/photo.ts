/** The height that keeps a photo's shape at this width, so the browser gets the right size and the page doesn't jump. */
export function heightAt(photo: { width?: number; height?: number }, width: number): number | undefined {
  return photo.width && photo.height ? Math.round((width * photo.height) / photo.width) : undefined;
}
