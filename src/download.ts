/** Descarcă un fișier generat în browser. */
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeName = (s: string) =>
  (s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'proiect').slice(0, 60);

export function exportProjectJson(p: { name: string }) {
  download(`${safeName(p.name)}.electrolego.json`, JSON.stringify(p, null, 2), 'application/json');
}
