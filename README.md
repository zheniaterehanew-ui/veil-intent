# VeilIntent

[![CI](https://github.com/zheniaterehanew-ui/veil-intent/actions/workflows/ci.yml/badge.svg)](https://github.com/zheniaterehanew-ui/veil-intent/actions/workflows/ci.yml)

**Confidential Cross-Chain Intents & Shielded ZEC ↔ BNB Chain Treasury/Agent Engine — powered by live NEAR Intents (`1click.chaindefuser.com`), exact `BigInt` non-uniform tranche obfuscation, AI-Agent Spend Caps, and standards-compliant ZIP-321 Zcash Payment URIs.**

Built for **BNB Privacy Hackathon — NEAR Intents ($10,000) & Shielded Labs × NoirWallet ($10,000)**.

- **Live Zero-Install Browser Studio (GitHub Pages):** [https://zheniaterehanew-ui.github.io/veil-intent/](https://zheniaterehanew-ui.github.io/veil-intent/)
- **HD Demo Video (Direct MP4):** [https://zheniaterehanew-ui.github.io/veil-intent/VeilIntent_Demo.mp4](https://zheniaterehanew-ui.github.io/veil-intent/VeilIntent_Demo.mp4)
- **Live Ed25519-Signed NEAR Intents Proof:** [`docs/live-proof.json`](./docs/live-proof.json)

---

## Dashboard Preview (Live NEAR Intents Solver Data)

### 1. Confidential Multi-Tranche Intent Planner & Live Ed25519 Solver Quotes (`BNB → ZEC`)
![VeilIntent Confidential Planner](demo/veilintent_planner.png)

### 2. Shielded ZEC Address Classifier (`Grade A+`) & ZIP-321 Payment URI Builder
![VeilIntent Zcash ZIP-321 Builder](demo/veilintent_zcash.png)

### 3. Live Cross-Chain Token Directory (`46` Active BSC · ZEC · NEAR Assets)
![VeilIntent Live Token Directory](demo/veilintent_tokens.png)

---

## Why VeilIntent Exists

1. **Confidential Treasury & AI-Agent Execution (NEAR Intents):** Naive single-transaction swaps on BNB Chain expose exact order size, execution timing, and cross-chain address links to MEV bots and clustering heuristics. VeilIntent splits orders into **3–5 non-uniform golden-ratio tranches** with exact `BigInt` conservation (`sum(tranches) === total`), staggered timing jitter, AI-agent spend-cap enforcement, and `confidentiality: "advanced"` (NEAR Private Shard + TEE) support via `1click.chaindefuser.com`.
2. **Bringing Shielded Zcash (`ZEC`) to BNB Chain (Shielded Labs × NoirWallet):** Natively quotes live `BNB / BSC USDT → ZEC` solver liquidity through NEAR Intents (`nep141:bnb.omdep.near` ↔ `nep141:zec.omft.near`), audits Zcash receivers (`Unified u1` Grade A+ vs `Sapling zs1` Grade A vs `Transparent t1` Grade D warning), and constructs standards-compliant **ZIP-321 URIs (`zcash:<u1...>?amount=...&memo=<base64url>`)** enforcing Zcash's 512-byte UTF-8 memo cap.

---

## Live Verified NEAR Intents Proof (Zero Mocks)

Executed live via `npm run demo` on December 23, 2026 (`docs/live-proof.json`, Plan SHA-256 `0c8f8138...62ca4c4e`):

| Tranche | Input (`BNB` on BSC) | Jitter Delay | Live Solver Output (`ZEC`) | Ed25519 Solver Signature |
|---|---|---|---|---|
| **#1 (43.7%)** | `1.0925 BNB` | `+0s` | **`0.6918743 ZEC`** (`$488.27`) | `ed25519:2cyULa2G7kHfqTAE2r...` |
| **#2 (34.9%)** | `0.8725 BNB` | `+75s` | **`0.55294021 ZEC`** (`$389.95`) | `ed25519:4hRVnRmVnh6E5rB4Uo...` |
| **#3 (21.4%)** | `0.535 BNB` | `+134s` | **`0.3392182 ZEC`** (`$239.11`) | `ed25519:4yYRskWkfvFQQMJcdD...` |

---

## Quick Start

```bash
npm install
npm run typecheck
npm run build
npm test      # 7/7 unit tests passing
npm run demo  # Live Ed25519-signed quotes from 1click.chaindefuser.com
```

Optional partner JWT for NEAR Private Shard + TEE confidential execution:
```bash
NEAR_INTENTS_JWT=<partner_jwt> npm run demo
```

## License

MIT — see [LICENSE](./LICENSE).
