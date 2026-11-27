import { useLayoutEffect, useRef, ViewTransition, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

const depth = (path: string) => path.split("/").filter(Boolean).length;

/**
 * Animates route changes with React's <ViewTransition>. React Router already
 * runs navigation inside startTransition, so each route swap becomes a native
 * view transition (browsers without support simply swap).
 *
 * Going deeper (list → detail) slides forward, coming back slides back, and
 * moving between sibling pages rises in place. The direction is written to
 * <html data-nav> during commit, where the CSS for the pseudo-elements reads it,
 * so the browser back button animates correctly too.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const previous = useRef(pathname);

  useLayoutEffect(() => {
    const from = depth(previous.current);
    const to = depth(pathname);
    document.documentElement.dataset.nav = to > from ? "forward" : to < from ? "back" : "lateral";
    previous.current = pathname;
  }, [pathname]);

  return (
    <ViewTransition key={pathname} enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
