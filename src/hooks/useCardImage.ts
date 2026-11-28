import { useEffect, useState } from "react";
import { storageService, type CardImageVariant } from "@/services/storageService";
import type { CardRecord } from "@/types/domain";

export function useCardImage(card: CardRecord, variant: CardImageVariant = "full") {
  const [src, setSrc] = useState<string | null>(() =>
    storageService.peekCardImageUrl(card, variant),
  );
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(false);

    const immediate = storageService.peekCardImageUrl(card, variant);
    if (immediate) {
      setSrc(immediate);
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
  }, [card.id, card.image_hash, card.image_path, variant]);

  return { src, error };
}