import { createHash } from "node:crypto";

export type ConfidentialityTier = "public" | "basic" | "advanced";

export interface TrancheItem {
  trancheIndex: number;
  weightBps: number;
  atomicAmount: string;
  formattedAmount: string;
  delaySeconds: number;
  confidentiality: ConfidentialityTier;
}

export interface ConfidentialSplitPlan {
  totalAtomic: string;
  totalFormatted: string;
  decimals: number;
  trancheCount: number;
  confidentiality: ConfidentialityTier;
  naiveLinkabilityScore: number; // 0 = perfectly private, 100 = fully exposed
  protectedLinkabilityScore: number;
  privacyGainPct: number;
  tranches: TrancheItem[];
  planSha256: string;
}

/**
 * Parses a positive decimal amount into exact BigInt base units (0 floating-point drift).
 */
export function parseDecimalToAtomic(input: string, decimals: number): bigint {
  const trimmed = input.trim();
  const re = new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`);
  if (!re.test(trimmed)) {
    throw new Error(`Invalid amount "${input}" for ${decimals} decimals.`);
  }
  const [whole = "0", frac = ""] = trimmed.split(".");
  const scale = 10n ** BigInt(decimals);
  const atomic = BigInt(whole) * scale + BigInt(frac.padEnd(decimals, "0"));
  if (atomic <= 0n) {
    throw new Error("Amount must be strictly greater than zero.");
  }
  return atomic;
}

export function formatAtomicToDecimal(atomic: bigint, decimals: number, maxDisplay = 6): string {
  const scale = 10n ** BigInt(decimals);
  const whole = atomic / scale;
  const frac = (atomic % scale).toString().padStart(decimals, "0");
  const sliced = frac.slice(0, Math.min(decimals, maxDisplay)).replace(/0+$/, "");
  return sliced.length > 0 ? `${whole.toString()}.${sliced}` : whole.toString();
}

/**
 * Non-uniform golden-ratio-perturbed tranche weights (avoids round 50/50 or 33/33/33 fingerprints
 * that chain-analysis clustering heuristics easily correlate across cross-chain bridges).
 */
const NON_UNIFORM_PROFILES: Record<number, number[]> = {
  1: [10000],
  2: [6180, 3820],
  3: [4370, 3490, 2140],
  4: [3380, 2790, 2240, 1590],
  5: [2740, 2360, 1980, 1670, 1250],
};

export function buildConfidentialSplitPlan(params: {
  totalAmount: string;
  decimals: number;
  trancheCount: number;
  confidentiality: ConfidentialityTier;
  minJitterSec?: number;
  maxJitterSec?: number;
  agentSpendCapAtomic?: bigint;
}): ConfidentialSplitPlan {
  const count = Math.max(1, Math.min(5, Math.floor(params.trancheCount)));
  const totalAtomic = parseDecimalToAtomic(params.totalAmount, params.decimals);

  if (params.agentSpendCapAtomic !== undefined && totalAtomic > params.agentSpendCapAtomic) {
    throw new Error(
      `AI Agent Policy Guard blocked intent: ${totalAtomic.toString()} exceeds configured spend cap ${params.agentSpendCapAtomic.toString()}.`
    );
  }

  const weights = NON_UNIFORM_PROFILES[count] ?? NON_UNIFORM_PROFILES[3];
  const totalWeight = BigInt(weights.reduce((a, b) => a + b, 0));

  const base = weights.map((w, idx) => {
    const num = totalAtomic * BigInt(w);
    return {
      idx,
      weightBps: w,
      atomic: num / totalWeight,
      rem: num % totalWeight,
    };
  });

  let leftover = totalAtomic - base.reduce((acc, x) => acc + x.atomic, 0n);
  const ranked = [...base].sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.idx - b.idx));
  for (let i = 0; i < ranked.length && leftover > 0n; i++) {
    ranked[i]!.atomic += 1n;
    leftover -= 1n;
  }

  const sumCheck = base.reduce((acc, x) => acc + x.atomic, 0n);
  if (sumCheck !== totalAtomic) {
    throw new Error("BigInt tranche invariant failure.");
  }

  const minJ = Math.max(5, params.minJitterSec ?? 18);
  const maxJ = Math.max(minJ + 10, params.maxJitterSec ?? 165);
  const stepSpan = Math.floor((maxJ - minJ) / Math.max(1, count));

  const tranches: TrancheItem[] = base.map((item, idx) => ({
    trancheIndex: idx + 1,
    weightBps: item.weightBps,
    atomicAmount: item.atomic.toString(),
    formattedAmount: formatAtomicToDecimal(item.atomic, params.decimals),
    delaySeconds: idx === 0 ? 0 : minJ + idx * stepSpan + ((item.weightBps % 17) + 3),
    confidentiality: params.confidentiality,
  }));

  // Linkability risk rubric (transparent heuristic comparing single public swap vs multi-tranche confidential intent)
  const naiveLinkabilityScore = 94;
  const tierReduction =
    params.confidentiality === "advanced" ? 56 : params.confidentiality === "basic" ? 42 : 14;
  const trancheReduction = (count - 1) * 7;
  const protectedLinkabilityScore = Math.max(8, naiveLinkabilityScore - tierReduction - trancheReduction);
  const privacyGainPct = Math.round(
    ((naiveLinkabilityScore - protectedLinkabilityScore) / naiveLinkabilityScore) * 100
  );

  const corePayload = {
    totalAtomic: totalAtomic.toString(),
    totalFormatted: formatAtomicToDecimal(totalAtomic, params.decimals),
    decimals: params.decimals,
    trancheCount: count,
    confidentiality: params.confidentiality,
    naiveLinkabilityScore,
    protectedLinkabilityScore,
    privacyGainPct,
    tranches,
  };
  const planSha256 = createHash("sha256").update(JSON.stringify(corePayload)).digest("hex");

  return { ...corePayload, planSha256 };
}
