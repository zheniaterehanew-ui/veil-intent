import type { ConfidentialityTier } from "./confidential-planner.js";

export const NEAR_INTENTS_API_BASE = "https://1click.chaindefuser.com";

export const CANONICAL_ASSETS = {
  bscBnb: {
    assetId: "nep141:bnb.omdep.near",
    symbol: "BNB",
    blockchain: "bsc",
    decimals: 18,
  },
  bscUsdt: {
    assetId: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
    symbol: "USDT (BSC)",
    blockchain: "bsc",
    decimals: 18,
  },
  bscUsdc: {
    assetId: "nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near",
    symbol: "USDC (BSC)",
    blockchain: "bsc",
    decimals: 18,
  },
  nearUsdc: {
    assetId: "nep141:17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1",
    symbol: "USDC (NEAR)",
    blockchain: "near",
    decimals: 6,
  },
  nearWnear: {
    assetId: "nep141:wrap.near",
    symbol: "wNEAR",
    blockchain: "near",
    decimals: 24,
  },
  zcashZec: {
    assetId: "nep141:zec.omft.near",
    symbol: "ZEC (Zcash)",
    blockchain: "zec",
    decimals: 8,
  },
} as const;

export interface OneClickToken {
  assetId: string;
  decimals: number;
  blockchain: string;
  symbol: string;
  price: number;
  priceUpdatedAt?: string;
  contractAddress?: string;
}

export interface OneClickQuoteParams {
  dry: boolean;
  originAsset: string;
  destinationAsset: string;
  amount: string;
  refundTo: string;
  recipient: string;
  slippageToleranceBps?: number;
  confidentiality?: ConfidentialityTier;
  depositType?: "ORIGIN_CHAIN" | "INTENTS";
  recipientType?: "DESTINATION_CHAIN" | "INTENTS";
  refundType?: "ORIGIN_CHAIN" | "INTENTS";
  jwtToken?: string;
}

export interface OneClickQuoteResponse {
  quote: {
    amountIn: string;
    amountInFormatted: string;
    amountInUsd: string;
    minAmountIn: string;
    amountOut: string;
    amountOutFormatted: string;
    amountOutUsd: string;
    minAmountOut: string;
    timeEstimate: number;
    depositAddress?: string;
  };
  signature: string;
  timestamp: string;
  correlationId: string;
  quoteRequest?: Record<string, unknown>;
}

export async function fetchSupportedTokens(
  chains: string[] = ["bsc", "zec", "near"]
): Promise<OneClickToken[]> {
  const res = await fetch(`${NEAR_INTENTS_API_BASE}/v0/tokens`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`NEAR Intents /v0/tokens returned HTTP ${res.status}`);
  }
  const all = (await res.json()) as OneClickToken[];
  const wanted = new Set(chains.map((c) => c.toLowerCase()));
  return all.filter(
    (t) =>
      wanted.has(String(t.blockchain).toLowerCase()) &&
      !String(t.symbol).toUpperCase().includes("DEPRECATED")
  );
}

export function buildOneClickQuotePayload(params: OneClickQuoteParams): Record<string, unknown> {
  const deadline = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const payload: Record<string, unknown> = {
    dry: params.dry,
    swapType: "EXACT_INPUT",
    slippageTolerance: params.slippageToleranceBps ?? 100,
    originAsset: params.originAsset,
    depositType: params.depositType ?? "ORIGIN_CHAIN",
    destinationAsset: params.destinationAsset,
    amount: params.amount,
    refundTo: params.refundTo,
    refundType: params.refundType ?? "ORIGIN_CHAIN",
    recipient: params.recipient,
    recipientType: params.recipientType ?? "DESTINATION_CHAIN",
    deadline,
  };
  // Only include explicit confidentiality tier when requested (basic/advanced require partner JWT)
  if (params.confidentiality && (params.confidentiality === "public" || params.jwtToken)) {
    payload.confidentiality = params.confidentiality;
  }
  return payload;
}

export async function requestNearIntentsQuote(
  params: OneClickQuoteParams
): Promise<OneClickQuoteResponse> {
  const payload = buildOneClickQuotePayload(params);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (params.jwtToken) {
    headers["Authorization"] = `Bearer ${params.jwtToken}`;
  }
  const res = await fetch(`${NEAR_INTENTS_API_BASE}/v0/quote`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`NEAR Intents /v0/quote HTTP ${res.status}: ${text}`);
  }
  return JSON.parse(text) as OneClickQuoteResponse;
}
