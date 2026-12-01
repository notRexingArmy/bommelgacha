import { useEffect, useRef, useState } from "react";

export function useInView<T extends HTMLElement>(rootMargin = "180px") {
  const ref = useRef<T | null>(null);
  const hasObserver = typeof IntersectionObserver !== "undefined";
  const [isInView, setIsInView] = useState(!hasObserver);
  const [hasEnteredView, setHasEnteredView] = useState(!hasObserver);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setIsInView(true);
      setHasEnteredView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
        if (entry.isIntersecting) {
          setHasEnteredView(true);
        }
      },
      { rootMargin },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin]);

  return { ref, isInView, hasEnteredView };
}
