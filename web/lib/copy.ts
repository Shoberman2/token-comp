/** Copies text. When the browser refuses, selects it where it is shown so the person can. Returns what to tell them. */
export async function copyText(text: string, shown: HTMLElement | null): Promise<string> {
  try {
    await navigator.clipboard.writeText(text);
    return "Copied";
  } catch {
    if (shown) window.getSelection()?.selectAllChildren(shown);
    return "Selected, now copy it";
  }
}
