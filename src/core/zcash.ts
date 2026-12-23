/**
 * Zcash address classifier & ZIP-321 Payment URI builder for shielded ZEC <-> BNB Chain flows.
 * Spec reference: https://zips.z.cash/zip-0321
 */

export type ZcashAddressType =
  | "UNIFIED_SHIELDED"
  | "SAPLING_SHIELDED"
  | "TRANSPARENT_P2PKH"
  | "TRANSPARENT_P2SH"
  | "INVALID";

export interface ZcashAddressClassification {
  address: string;
  type: ZcashAddressType;
  isShielded: boolean;
  privacyGrade: "A+" | "A" | "D" | "F";
  recommendation: string;
}

const MAX_ZCASH_MEMO_BYTES = 512;

export function classifyZcashAddress(raw: string): ZcashAddressClassification {
  const addr = raw.trim();
  if (/^u1[0-9a-z]{60,400}$/.test(addr)) {
    return {
      address: addr,
      type: "UNIFIED_SHIELDED",
      isShielded: true,
      privacyGrade: "A+",
      recommendation: "Unified Address (Orchard/Sapling): optimal shielded privacy for ZEC <-> BNB Chain settlement.",
    };
  }
  if (/^zs1[0-9a-z]{70,90}$/.test(addr)) {
    return {
      address: addr,
      type: "SAPLING_SHIELDED",
      isShielded: true,
      privacyGrade: "A",
      recommendation: "Sapling shielded address: strong privacy; consider upgrading to a Unified (u1) address for Orchard support.",
    };
  }
  if (/^t1[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr)) {
    return {
      address: addr,
      type: "TRANSPARENT_P2PKH",
      isShielded: false,
      privacyGrade: "D",
      recommendation: "WARNING: Transparent t1 address exposes amounts and linkages on-chain. Use a Unified (u1) shielded receiver whenever supported.",
    };
  }
  if (/^t3[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr)) {
    return {
      address: addr,
      type: "TRANSPARENT_P2SH",
      isShielded: false,
      privacyGrade: "D",
      recommendation: "WARNING: Transparent t3 script address is fully public on-chain. Shield funds via a Unified (u1) address for privacy.",
    };
  }
  return {
    address: addr,
    type: "INVALID",
    isShielded: false,
    privacyGrade: "F",
    recommendation: "Invalid Zcash address format (expected Unified u1..., Sapling zs1..., or Transparent t1.../t3...).",
  };
}

/**
 * Encodes a UTF-8 memo into ZIP-321 Base64URL (unpadded) with Zcash 512-byte protocol enforcement.
 */
export function encodeZip321Memo(memoText: string): string {
  const bytes = Buffer.from(memoText, "utf8");
  if (bytes.length > MAX_ZCASH_MEMO_BYTES) {
    throw new Error(
      `Zcash memo exceeds ${MAX_ZCASH_MEMO_BYTES}-byte protocol limit (got ${bytes.length} bytes).`
    );
  }
  return bytes.toString("base64url");
}

export function decodeZip321Memo(base64Url: string): string {
  return Buffer.from(base64Url, "base64url").toString("utf8");
}

export interface Zip321PaymentRequest {
  address: string;
  amountZec: string;
  memo?: string;
  label?: string;
  message?: string;
}

/**
 * Constructs a standards-compliant ZIP-321 URI:
 *   zcash:<address>?amount=<zec>&memo=<base64url>&label=<uri>&message=<uri>
 */
export function buildZip321Uri(req: Zip321PaymentRequest): string {
  const cls = classifyZcashAddress(req.address);
  if (cls.type === "INVALID") {
    throw new Error(cls.recommendation);
  }
  const amt = req.amountZec.trim();
  if (!/^\d+(\.\d{1,8})?$/.test(amt) || Number(amt) <= 0) {
    throw new Error(`Invalid ZEC amount "${req.amountZec}" (expected positive decimal with <= 8 decimals).`);
  }

  const params: string[] = [`amount=${amt}`];
  if (req.memo && req.memo.trim().length > 0) {
    if (!cls.isShielded) {
      throw new Error("ZIP-321 memo field is only permitted for shielded (u1/zs1) Zcash addresses.");
    }
    params.push(`memo=${encodeZip321Memo(req.memo.trim())}`);
  }
  if (req.label && req.label.trim().length > 0) {
    params.push(`label=${encodeURIComponent(req.label.trim())}`);
  }
  if (req.message && req.message.trim().length > 0) {
    params.push(`message=${encodeURIComponent(req.message.trim())}`);
  }
  return `zcash:${cls.address}?${params.join("&")}`;
}
