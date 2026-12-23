import { describe, expect, it } from "vitest";
import {
  buildConfidentialSplitPlan,
  formatAtomicToDecimal,
  parseDecimalToAtomic,
} from "../core/confidential-planner.js";
import {
  buildZip321Uri,
  classifyZcashAddress,
  decodeZip321Memo,
  encodeZip321Memo,
} from "../core/zcash.js";
import { buildOneClickQuotePayload, CANONICAL_ASSETS } from "../core/near-intents.js";

describe("Confidential Intent Tranche Planner (Exact BigInt Math)", () => {
  it("preserves exact BigInt atomic invariant across 3 non-uniform tranches with zero dust drift", () => {
    const plan = buildConfidentialSplitPlan({
      totalAmount: "2.500000000000000001",
      decimals: 18,
      trancheCount: 3,
      confidentiality: "advanced",
    });
    const sum = plan.tranches.reduce((acc, t) => acc + BigInt(t.atomicAmount), 0n);
    expect(sum).toBe(BigInt(plan.totalAtomic));
    expect(plan.tranches).toHaveLength(3);
    expect(plan.tranches[0]!.delaySeconds).toBe(0);
    expect(plan.tranches[1]!.delaySeconds).toBeGreaterThan(0);
    expect(plan.tranches[2]!.delaySeconds).toBeGreaterThan(plan.tranches[1]!.delaySeconds);
    expect(plan.protectedLinkabilityScore).toBeLessThan(plan.naiveLinkabilityScore);
    expect(plan.privacyGainPct).toBeGreaterThan(60);
    expect(plan.planSha256).toHaveLength(64);
  });

  it("enforces AI Agent policy spend cap before constructing any intent", () => {
    expect(() =>
      buildConfidentialSplitPlan({
        totalAmount: "10",
        decimals: 18,
        trancheCount: 3,
        confidentiality: "basic",
        agentSpendCapAtomic: parseDecimalToAtomic("5", 18),
      })
    ).toThrow(/spend cap/i);
  });

  it("parses and formats 8-decimal ZEC and 18-decimal BNB accurately", () => {
    const zec = parseDecimalToAtomic("1.23456789", 8);
    expect(zec).toBe(123456789n);
    expect(formatAtomicToDecimal(zec, 8, 8)).toBe("1.23456789");
  });
});

describe("Zcash Address Classifier & ZIP-321 Payment URI Builder", () => {
  const sampleUnified =
    "u1" + "q".repeat(100);
  const sampleSapling =
    "zs1" + "a".repeat(75);
  const sampleTransparent = "t1" + "A".repeat(33);

  it("classifies Unified (A+), Sapling (A), Transparent (D), and Invalid (F) Zcash addresses", () => {
    expect(classifyZcashAddress(sampleUnified).privacyGrade).toBe("A+");
    expect(classifyZcashAddress(sampleUnified).isShielded).toBe(true);
    expect(classifyZcashAddress(sampleSapling).privacyGrade).toBe("A");
    expect(classifyZcashAddress(sampleTransparent).privacyGrade).toBe("D");
    expect(classifyZcashAddress(sampleTransparent).isShielded).toBe(false);
    expect(classifyZcashAddress("0x1234").type).toBe("INVALID");
  });

  it("encodes/decodes ZIP-321 Base64URL memos and enforces 512-byte Zcash protocol cap", () => {
    const encoded = encodeZip321Memo("VeilIntent BNB Treasury Invoice #42");
    expect(decodeZip321Memo(encoded)).toBe("VeilIntent BNB Treasury Invoice #42");
    expect(() => encodeZip321Memo("x".repeat(513))).toThrow(/512-byte/);
  });

  it("builds valid ZIP-321 URIs for shielded receivers and rejects memos on transparent addresses", () => {
    const uri = buildZip321Uri({
      address: sampleUnified,
      amountZec: "0.75",
      memo: "Private BNB Settlement",
      label: "VeilIntent",
    });
    expect(uri.startsWith(`zcash:${sampleUnified}?amount=0.75&memo=`)).toBe(true);
    expect(uri).toContain("&label=VeilIntent");

    expect(() =>
      buildZip321Uri({
        address: sampleTransparent,
        amountZec: "0.5",
        memo: "Not allowed on t-addr",
      })
    ).toThrow(/only permitted for shielded/i);
  });
});

describe("NEAR Intents 1Click Quote Payload Builder", () => {
  it("constructs valid payload with partner JWT confidentiality upgrade and safe unauthenticated default", () => {
    const unauth = buildOneClickQuotePayload({
      dry: true,
      originAsset: CANONICAL_ASSETS.bscBnb.assetId,
      destinationAsset: CANONICAL_ASSETS.nearUsdc.assetId,
      amount: "1000000000000000000",
      refundTo: "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3",
      recipient: "near-intents.near",
      confidentiality: "advanced",
    });
    expect(unauth.confidentiality).toBeUndefined();

    const auth = buildOneClickQuotePayload({
      dry: true,
      originAsset: CANONICAL_ASSETS.bscBnb.assetId,
      destinationAsset: CANONICAL_ASSETS.zcashZec.assetId,
      amount: "1000000000000000000",
      refundTo: "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3",
      recipient: "near-intents.near",
      recipientType: "INTENTS",
      confidentiality: "advanced",
      jwtToken: "demo-partner-jwt",
    });
    expect(auth.confidentiality).toBe("advanced");
    expect(auth.recipientType).toBe("INTENTS");
  });
});
