import { Fragment } from "react";

/**
 * Renders a URL with a line-break opportunity after each "/", so a link that is too wide for a
 * narrow screen wraps between path segments ("go.yourbrand.com/" + "spring-sale") instead of in
 * the middle of a word. Pair it with `wrap-anywhere` as a fallback for a single segment that is
 * still too long.
 */
export function BreakableUrl({ text }: { text: string }) {
  return text.split("/").map((segment, index) => (
    // Segments are static and never reorder, so the index is a stable key.
    <Fragment key={index}>
      {index > 0 ? (
        <>
          /<wbr />
        </>
      ) : null}
      {segment}
    </Fragment>
  ));
}
