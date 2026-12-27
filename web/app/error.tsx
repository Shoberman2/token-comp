"use client";

import ErrorPage from "@/components/ErrorPage";

/** When not even the frame around a page could be made, for example because sign-in can't be reached. */
export default function RootError(props: React.ComponentProps<typeof ErrorPage>) {
  return (
    <main className="page flex-1 py-10">
      <ErrorPage {...props} />
    </main>
  );
}
