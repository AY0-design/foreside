import type { ComponentProps } from "react";
import NextLink from "next/link";

/**
 * next/link with prefetching off. Lists here link to dozens of player and team pages, and prefetching
 * would render every one of them on the server just because its link scrolled into view.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
