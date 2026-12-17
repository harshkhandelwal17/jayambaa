# Amba Plastolite (July 2026) — Catalogue Analysis & Unresolved Data Report

**Prepared for:** Amba Plastolite (Indore, M.P.)  
**Development Partner:** NexisparkX Private Limited  
**Source Document:** Amba Plastolite July 2026 Catalogue PDF (Pages 1–46)

---

## 1. Executive Summary

- **Total Catalogue Pages:** 46
  - Page 1: Cover & Company Contact Details (plus 4 uncatalogued thumbnail previews)
  - Pages 2–44: 43 Product / Variation Entries
  - Page 45: Standard Cap Colour Chart (10 colours)
  - Page 46: Minimum Packing Rules (7 numbered sections)
- **Key Domain Distinction:** The label `"Packing"` on pages 2–44 denotes **bottle/container capacity** (e.g., `1000 ml`, `500 ml`, `250 gm`), **not** order quantity or box packing. Actual minimum order/packing quantities are defined separately on Page 46.
- **Logical Grouping Recommendation (Subject to Admin Approval):** Several catalogue pages represent colour, finish, or dome variations of the same base model family (35 logical product families from 43 pages). Both individual entries and suggested parent-child groupings are preserved in `docs/catalogue_import.json`.

---

## 2. Company Metadata (Page 1)

- **Brand Name:** Amba Plastolite
- **Adm. Office:** 71 Anand Nagar, Behind Sapna Sangeeta, Indore, 452001, M.P. - India
- **Works:** 128 Bardana Mandi, Patthar Mudla Road, Palda, Indore, 452001, M.P. - India
- **Phone & WhatsApp:** `+91 98260 68066`
- **Email:** `ambaplasto@gmail.com`
- **Website (as printed):** `www.ambaplsolite.com` *(flagged typo — verify whether actual domain is `www.ambaplastolite.com`)*

---

## 3. Suggested Logical Product Groupings (43 Entries → 35 Logical Models)

| # | Logical Family | Catalogue Pages / Variations | Category |
|---|---|---|---|
| 1 | **Flair Regular** | Page 2: Flair Regular (White) · Page 3: Flair Regular Black (On Order / Made-to-Order) | HDPE Bottles |
| 2 | **Horizon** | Page 4: Horizon | HDPE Bottles |
| 3 | **Butterfly** | Page 5: Butterfly | HDPE Bottles |
| 4 | **Double Line** | Page 6: Double Line | HDPE Bottles |
| 5 | **Three Line** | Page 7: Three Line | HDPE Bottles |
| 6 | **Crown** | Page 8: Crown | HDPE Bottles |
| 7 | **Bufro Missile** | Page 9: Bufro Missile | HDPE Bottles |
| 8 | **Vita** | Page 10: Vita | HDPE Bottles |
| 9 | **Mono** | Page 11: Mono | HDPE Bottles |
| 10 | **IBM Shape (Heavy)** | Page 12: IBM Shape (Heavy) | HDPE Bottles |
| 11 | **Briyo** | Page 13: Briyo (White & Gold) | HDPE Bottles |
| 12 | **Pari** | Page 14: Pari (White) · Page 15: Pari Pearl (Pearl) | HDPE Bottles |
| 13 | **Geetam Square** | Page 16: Geetam Square | HDPE Bottles |
| 14 | **Greta** | Page 17: Greta | HDPE Bottles |
| 15 | **Apsa Square** | Page 18: Apsa Square | HDPE Bottles |
| 16 | **BASF Square** | Page 19: BASF Square (White & Pearl) | HDPE Bottles |
| 17 | **Cora** | Page 20: Cora Dom · Page 21: Cora Old | HDPE Bottles |
| 18 | **Speedo** | Page 22: Speedo (White & Black) | HDPE Bottles |
| 19 | **Single Neck** | Page 23: Single Neck | Single & Twin Neck Bottles |
| 20 | **Twin Neck** | Page 24: Twin Neck | Single & Twin Neck Bottles |
| 21 | **Proton Regular** | Page 25: Proton Regular | Small Bottles & Dibbies |
| 22 | **Nutron** | Page 26: Nutron | Small Bottles & Dibbies |
| 23 | **Mozo** | Page 27: Mozo (100ml–5L) · Page 28: Mozo Large Capacity (2L–5L) | Large Containers |
| 24 | **Ema Plain + Flat Dom** | Page 29: Ema Plain+Flat Dom | Powder Boxes |
| 25 | **Ema Gold Box** | Page 30: Ema Gold Box | Powder Boxes |
| 26 | **Humic Powder Box** | Page 31: Black Box · Page 32: Black Box - 4 Line Dom · Page 33: White Box · Page 34: White Box with 4 Line Dom | Powder Boxes |
| 27 | **Mercury Powder Box** | Page 35: Mercury Powder Box | Powder Boxes |
| 28 | **Flora C-7 Box** | Page 36: Flora C-7 Box | Powder Boxes |
| 29 | **Nutra Box** | Page 37: Nutra Box (With Dom / Without Dom) | Powder Boxes |
| 30 | **Ema10** | Page 38: Ema10 (With Cap / With Dom) | Small Bottles & Dibbies |
| 31 | **Start 25** | Page 39: Start 25 | Small Bottles & Dibbies |
| 32 | **Met Set** | Page 40: Met Set (200ml & 8gm) | Small Bottles & Dibbies |
| 33 | **Nova Pearl** | Page 41: Nova Pearl | Small Bottles & Dibbies |
| 34 | **PREMIUM** | Page 42: PREMIUM (White & Pearl/Colour) | HDPE Bottles |
| 35 | **Star & Octa (Out of M.P.)** | Page 43: Star (Only out of M.P.) · Page 44: Octa (Only out of M.P.) | HDPE Bottles |

---

## 4. Standard Cap Colours (Page 45)

1. `D Blue` — Dark Blue
2. `L Blue` — Light Blue
3. `D Green` — Dark Green
4. `L Green` — Light Green
5. `Purple` — Purple
6. `Black` — Black
7. `Red` — Red
8. `Orange` — Orange
9. `G Yellow` — Golden Yellow
10. `White` — White

*Note:* Powder boxes (e.g., Ema Gold Box, Flora C-7 Box, Nova Pearl) and specialty caps (dome caps, induction caps, measurement caps) have model-specific compatibility and should not automatically inherit all 10 bottle screw-cap colours without admin verification.

---

## 5. Unresolved / Ambiguous Catalogue Items Flagged for Administrator Review

### A. Pricing Discrepancies & Missing Accessory Prices
1. **Mozo 5 Ltr Price Conflict (Pages 27 vs 28):**
   - Page 27 (`Mozo`): `5 Ltr` listed at **₹65/-**.
   - Page 28 (`Mozo` White large capacities): `5 Ltr` listed at **₹64/-**.
   - *Action:* Confirm whether ₹65 vs ₹64 reflects a different neck/weight specification or a print typo.
2. **Horizon Measurement Cap Rate (Page 4):**
   - Listed as `Measurement Cap Extra @ 1.75/-` across all sizes (`1000, 500, 250, 100, 50, 25, 20 ml`). Unlike Flair/Butterfly (which charge ₹2.50 for 250–1000 ml and ₹1.75 for 50–100 ml), clarify if ₹1.75 applies uniformly to 250–1000 ml and whether 25 ml / 20 ml support a measurement cap.
3. **Unpriced Extra Accessories:**
   - **Measurement Cap price omitted** on: `Double Line` (p.6), `Crown` (p.8), `Vita` (p.10), `Mono` (p.11), `IBM Shape (Heavy)` (p.12), `Briyo` (p.13), `Pari` (p.14), `Pari Pearl` (p.15), `Geetam Square` (p.16), `Greta` (p.17), `Apsa Square` (p.18), `BASF Square` (p.19), `Proton Regular` (p.25), `Nutron` (p.26), `Mozo` (p.27–28).
   - **Wad price omitted** on: `IBM Shape (Heavy)` (p.12), `Speedo` (p.22), `Ema Plain+Flat Dom` (p.29), `Ema Gold Box` (p.30).
   - **Foil price omitted** on: `Ema Plain+Flat Dom` (p.29), `Ema Gold Box` (p.30) (whereas `Ema10` & `Start 25` specify `foil @ .25/-`).
   - **Three Line (p.7):** Photo shows measurement caps, but caption omits `(Measurement Cap Extra)`.
   - **Nutron (p.26):** Caption `(Mesure Cap+Indction)` does not clarify whether Measurement Cap and Induction are included in base price or extra.

### B. Capacity, Unit & Component Ambiguities
4. **Ema10 (Page 38):** Capacity and unit are missing from the page (likely `10 gm` or `10 ml`).
5. **Start 25 (Page 39 vs Page 46):** Page 39 says `25ml / 15gm (Without Inner)`, whereas Page 46 lists `Start 25gm - 1000`.
6. **Met Set / Mat (Page 40 vs Page 46):** Page 40 mixes units (`200ml` and `8gm`) under `Met Set`; Page 46 spells it `Mat 8gm - 1000` and omits `200ml`.
7. **Flora C-7 Box (Page 36):** Listed under powder/box designs (`Box`) with `500, 250, 100, 50ml` — confirm whether 500/250/100 are ml or gm.
8. **Nova Pearl (Page 41):** Model name is `Nova Pearl`, yet rate row is labelled `White`. Confirm body colour.
9. **Octa (Page 44):** Caption says `(Bottle +cap +inner gm)` with no gram weights filled in (unlike Star on p.43 which states `13.5 gm + inner 2.5gm`).
10. **BASF Square (Page 19):** Rate table lists `White` and `Pearl`, while the product photo shows a golden/amber container alongside white/pearl. Confirm if Gold is also available.
11. **Cover Page Thumbnails (Page 1):** Shows `Glow Silica Clear`, `Glow Silica Green`, `Shine Silica 48`, `Shine Silica 38`, which have no dedicated product pages in pages 2–44.

### C. Minimum Packing Ambiguities (Page 46)
12. **Duplicate / Conflicting Section Headings (5, 6, 7):**
    - Sections 5, 6, and 7 on Page 46 are all titled **`Single/Twin neck Bottles`**.
    - Sections 5 and 6 list identical rules (`1 Ltr - 250, 500ml - 500, 250ml - 500, 100ml - 500, 50ml - 1000`).
    - Section 7 lists different rules (`1 Ltr - 150, 500ml - 200, 250ml - 500, 100ml - 1000, 50ml - 1500`) — likely intended for another container group (e.g., Large Containers / Special Shapes).
13. **Split Packing Options (`500/1000`):**
    - `HDPE Bottles` `250ml` and `100ml` specify `-500/1000`. Confirm which models pack at 500 vs 1000, or whether both pack sizes are valid options.
14. **Uncovered Capacities on Page 46:**
    - `Mozo`: `5 Ltr`, `4 Ltr`, `3 Ltr`, `2 Ltr`
    - `Cora Dom` / `Cora Old` / `Pari` / `Speedo` / `Met Set`: `600ml`, `300ml`, `200ml`, `150ml`, `120ml`, `60ml`, `30ml`
    - `Ema10`, `Nova Pearl`, `Mercury Powder Box`, `Flora C-7 Box`

### D. Regional & Manufacturing Rules
15. **Star & Octa (Pages 43–44):** Explicitly state `Only for out of M.P.` — enforce state-based customer eligibility (`customer.state !== 'Madhya Pradesh'` / `'MP'`), configurable by admin.
16. **Flair Regular Black (Page 3):** Marked `On Order` (made-to-order flag + configurable lead-time/MOQ note).
17. **Cap Removal Permission:** Catalogue rates bundle `(Bottle+cap+inner)` or `(Bottle+cap)`. Admin must confirm which products permit ordering `"Without Cap"`.
