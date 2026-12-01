import { useEffect, useState } from "react";
import { storageService, type CardImageVariant } from "@/services/storageService";
import type { CardRecord } from "@/types/domain";

function isDirectPreviewUrl(path: string): boolean {
  return path.startsWith("blob:") || path.startsWith("data:") || path.startsWith("https://");
}

export function useCardImage(
  card: CardRecord,
  variant: CardImageVariant = "full",
  enabled = true,
) {
  const [src, setSrc] = useState<string | null>(() =>
    isDirectPreviewUrl(card.image_path)
      ? card.image_path
      : storageService.peekCardImageUrl(card, variant),
  );
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(false);

    if (isDirectPreviewUrl(card.image_path)) {
      setSrc(card.image_path);
      return;
    }

    const immediate = storageService.peekCardImageUrl(card, variant);
    if (immediate) {
      setSrc(immediate);
      return;
    }

    if (!enabled) {
      return;
    }

    setSrc(null);
    storageService
      .getCardImageUrl(card, variant)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [card.id, card.image_hash, card.image_path, variant, enabled]);

  return { src, error };
}
