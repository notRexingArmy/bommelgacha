import type {
  AvailableRecapsResult,
  RecapPeriodType,
  RecapScope,
  RecapWrappedResult,
} from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export const recapService = {
  async fetchRecap(params: {
    periodType: RecapPeriodType;
    periodKey?: string | null;
    scope: RecapScope;
    liveCurrent?: boolean;
  }): Promise<RecapWrappedResult> {
    const { data, error } = await getSupabaseClient().rpc("get_recap_wrapped", {
      p_period_type: params.periodType,
      p_period_key: params.periodKey ?? null,
      p_scope: params.scope,
      p_live_current: Boolean(params.liveCurrent),
    });
    if (error) throw new Error(error.message);
    return data as unknown as RecapWrappedResult;
  },

  async listAvailableRecaps(
    periodType: RecapPeriodType,
    scope: RecapScope,
  ): Promise<AvailableRecapsResult> {
    const { data, error } = await getSupabaseClient().rpc("list_available_recaps", {
      p_period_type: periodType,
      p_scope: scope,
    });
    if (error) throw new Error(error.message);
    return data as unknown as AvailableRecapsResult;
  },
};
