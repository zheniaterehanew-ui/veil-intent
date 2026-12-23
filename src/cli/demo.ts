import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildConfidentialSplitPlan } from "../core/confidential-planner.js";
import {
  CANONICAL_ASSETS,
  fetchSupportedTokens,
  requestNearIntentsQuote,
} from "../core/near-intents.js";
import { buildZip321Uri, classifyZcashAddress } from "../core/zcash.js";

async function main() {
  const jwtToken = process.env.NEAR_INTENTS_JWT;
  console.log("[VeilIntent] 1/4 Fetching live BNB / ZEC / NEAR tokens from NEAR Intents 1Click API...");
  const tokens = await fetchSupportedTokens(["bsc", "zec", "near"]);
  console.log(`             Loaded ${tokens.length} active cross-chain tokens (zero deprecated).`);

  console.log("[VeilIntent] 2/4 Building 3-tranche Confidential Intent split plan for 2.5 BNB...");
  const plan = buildConfidentialSplitPlan({
    totalAmount: "2.5",
    decimals: CANONICAL_ASSETS.bscBnb.decimals,
    trancheCount: 3,
    confidentiality: "advanced",
  });

  console.log("[VeilIntent] 3/4 Requesting live Ed25519-signed solver quotes for all 3 BNB -> ZEC (INTENTS) tranches...");
  const quotedTranches = [];
  for (const tranche of plan.tranches) {
    const res = await requestNearIntentsQuote({
      dry: true,
      originAsset: CANONICAL_ASSETS.bscBnb.assetId,
      destinationAsset: CANONICAL_ASSETS.zcashZec.assetId,
      amount: tranche.atomicAmount,
      refundTo: "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3",
      recipient: "near-intents.near",
      recipientType: "INTENTS",
      slippageToleranceBps: 100,
      confidentiality: "advanced",
      jwtToken,
    });
    quotedTranches.push({
      ...tranche,
      amountOutFormatted: res.quote.amountOutFormatted,
      amountOutUsd: res.quote.amountOutUsd,
      minAmountOut: res.quote.minAmountOut,
      timeEstimateSec: res.quote.timeEstimate,
      solverSignature: res.signature,
      correlationId: res.correlationId,
      quotedAt: res.timestamp,
    });
    console.log(
      `             Tranche #${tranche.trancheIndex} (${tranche.formattedAmount} BNB, +${tranche.delaySeconds}s) -> ${res.quote.amountOutFormatted} ZEC ($${Number(res.quote.amountOutUsd).toFixed(2)}) | sig ${res.signature.slice(0, 26)}...`
    );
  }

  console.log("[VeilIntent] 4/4 Requesting live BNB -> NEAR USDC quote & building ZIP-321 Zcash URI...");
  const bnbToUsdc = await requestNearIntentsQuote({
    dry: true,
    originAsset: CANONICAL_ASSETS.bscBnb.assetId,
    destinationAsset: CANONICAL_ASSETS.nearUsdc.assetId,
    amount: "1000000000000000000",
    refundTo: "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3",
    recipient: "near-intents.near",
    recipientType: "DESTINATION_CHAIN",
    slippageToleranceBps: 100,
    confidentiality: "advanced",
    jwtToken,
  });

  const sampleShielded =
    "u1" + "q7x9p2m4k8v3n5r6t2w8y4z9c3d5f7g2h8j4k6m9n2p5q7r3s8t4v6w2x9y3z5a7b9c4d6e8f2g5h7j9k3m6n8p2q4r6s8t2v4w6x8y2z4";
  const zecClass = classifyZcashAddress(sampleShielded);
  const zip321Uri = buildZip321Uri({
    address: sampleShielded,
    amountZec: quotedTranches.reduce((s, t) => s + Number(t.amountOutFormatted), 0).toFixed(6),
    memo: `VeilIntent Confidential Settlement | Plan ${plan.planSha256.slice(0, 12)}`,
    label: "VeilIntent Shielded ZEC Treasury",
  });

  const proof = {
    generatedAt: new Date().toISOString(),
    apiBase: "https://1click.chaindefuser.com",
    partnerJwtConfigured: Boolean(jwtToken),
    tokenCount: tokens.length,
    featuredPricesUsd: {
      BNB: tokens.find((t) => t.assetId === CANONICAL_ASSETS.bscBnb.assetId)?.price ?? null,
      ZEC: tokens.find((t) => t.assetId === CANONICAL_ASSETS.zcashZec.assetId)?.price ?? null,
      wNEAR: tokens.find((t) => t.assetId === CANONICAL_ASSETS.nearWnear.assetId)?.price ?? null,
    },
    confidentialPlan: {
      ...plan,
      quotedTranches,
    },
    bnbToNearUsdcQuote: {
      amountInBnb: "1.0",
      amountOutUsdc: bnbToUsdc.quote.amountOutFormatted,
      amountOutUsd: bnbToUsdc.quote.amountOutUsd,
      timeEstimateSec: bnbToUsdc.quote.timeEstimate,
      solverSignature: bnbToUsdc.signature,
      correlationId: bnbToUsdc.correlationId,
    },
    zcashShieldedProof: {
      classification: zecClass,
      zip321Uri,
    },
  };

  await mkdir(path.join(process.cwd(), "docs"), { recursive: true });
  await writeFile(path.join(process.cwd(), "docs", "live-proof.json"), JSON.stringify(proof, null, 2), "utf8");
  console.log(`\nSaved live Ed25519-signed NEAR Intents proof to docs/live-proof.json (Plan SHA-256: ${plan.planSha256})`);
}

main().catch((err) => {
  console.error("[VeilIntent Demo Error]", err);
  process.exit(1);
});
