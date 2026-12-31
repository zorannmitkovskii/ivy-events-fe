const VIDEO_EXTENSIONS = /\.(mp4|mov|webm|avi|mkv|m4v)(\?|$)/i;

export function isVideo(item) {
  return !!item.fileType?.startsWith("video") || VIDEO_EXTENSIONS.test(item.url || "") || VIDEO_EXTENSIONS.test(item.name || "");
}

/**
 * One page of an event's photos as the server answers it, for every screen that
 * shows them (US-04): the overview read the answer its own way and never found any.
 *
 * @returns {{ items: Array, last: boolean, total: number }} total counts all pages
 */
export function galleryPage(answer) {
  const page = answer?.data ?? answer;
  const content = Array.isArray(page?.content) ? page.content : Array.isArray(page) ? page : [];
  return {
    items: content.map((item) => ({
      id: item.id,
      url: item.fileUrl || item.url,
      thumb: item.thumbUrl || item.fileUrl || item.url,
      name: item.fileName || item.fileUrl?.split("/").pop()?.split("?")[0] || "",
      fileType: item.fileType,
      fileSize: item.fileSize,
    })),
    last: page?.last ?? true,
    total: page?.totalElements ?? page?.page?.totalElements ?? content.length,
  };
}
