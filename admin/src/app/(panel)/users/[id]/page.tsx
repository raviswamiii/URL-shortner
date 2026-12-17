import type { Metadata } from "next";
import { Suspense } from "react";
import { UserDetailView } from "@/components/users/UserDetailView";

export const metadata: Metadata = { title: "Account" };

/**
 * The id is only known at request time. With Cache Components the params promise must be read
 * inside a Suspense boundary, so the rest of the page can still be prerendered.
 */
export default function UserPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading the account...</p>}>
      {params.then(({ id }) => (
        <UserDetailView id={id} />
      ))}
    </Suspense>
  );
}
