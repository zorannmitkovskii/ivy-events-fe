import apiClient from "@/services/api";

/** Saves a PDF only a signed-in caller may read, so it cannot be a plain link. */
export async function savePdf(path, name, params) {
  const res = await apiClient.get(path, { params, responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
