import { Clock, ShoppingBag } from "lucide-react";
import { useTranslation } from "react-i18next";

export function ShopPage() {
  const { t } = useTranslation();

  return (
    <div className="w-full space-y-6 px-6 py-5">
      <div className="flex items-center gap-2.5">
        <ShoppingBag className="h-5 w-5 text-indigo-400" />
        <h1 className="text-2xl font-black tracking-tight text-white">{t("shop.title")}</h1>
      </div>

      <section className="flex min-h-[380px] flex-col items-center justify-center rounded-3xl border border-white/[0.07] bg-surface-900 p-10 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
          <Clock className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-black tracking-tight text-white">
          {t("shop.futureUpdateTitle")}
        </h2>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
          {t("shop.futureUpdateDesc")}
        </p>
      </section>
    </div>
  );
}