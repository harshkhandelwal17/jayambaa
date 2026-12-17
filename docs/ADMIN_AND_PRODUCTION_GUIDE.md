# Amba Plastolite — Administrator & Production Staff User Guide

## A. Administrator Guide
1. **Default Seed Login:** `admin` / `AmbaAdmin@2026` *(change immediately in production)*.
2. **Creating Customer Accounts:** Go to **Customers → Add Customer**. Share the generated `CUST-XXXX` (or mobile number) and initial password with the client. Customers cannot self-register.
3. **Resolving Flagged Catalogue Data:** Go to **Products → Filter: Needs Admin Review** to verify Mozo 5L pricing, Page 46 packing ambiguities, and omitted accessory prices, then click **Mark Verified**.
4. **Uploading Product & Cap Photos (Cloudinary):** Click **Upload Photo** on any product in **Products** or cap/accessory in **Caps & Accessories**. Images are converted to optimized WebP automatically.
5. **Pricing Policy:** Go to **Settings → Customer Pricing Visibility**. Default is **Hidden** until confirmed.
6. **Confirming & Releasing Orders:**
   - Open **Orders**, call the customer on their listed mobile number if adjustments are needed, adjust quantities/rates, enter a **Revision Reason**, and click **Save New Revision**.
   - Click **Confirm Order**, then **Release to Production** to generate the Production Job Sheet.
   - If you edit an order *after* production release, the previous job sheet is automatically marked **Superseded** and production staff must acknowledge the new revision.

## B. Production Staff Guide
1. **Default Seed Login:** `production` / `AmbaProd@2026`.
2. **Released Orders:** View only orders released by administrators. Confidential customer pricing is hidden.
3. **Acknowledging & Printing:** Click **Acknowledge Instructions** (mandatory when a new or revised job arrives) and **Print Job Sheet PDF** for the A4 shop-floor printout.
4. **Consolidated Batch View:** Switch to **Consolidated Batch View** to see total manufacturing demand grouped by Product, Capacity, Body Colour, Cap Type & Cap Colour, while keeping clickable traceability to each order.
5. **Recording Progress:** Enter completed quantities per line and click **Start / Update Production**, **Save Partial Completion**, or **Mark Production Complete**.
