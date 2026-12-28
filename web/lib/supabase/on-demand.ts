/** The sign-in library in the browser, fetched when it is first needed so no page has to wait for it. */
export async function loadClient() {
  return (await import("./client")).createClient();
}
