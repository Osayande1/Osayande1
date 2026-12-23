-- Migration 0030 — supplier feed column mapping (item 6).
-- Real public price lists rarely use ARCHSPHERE's column names, so a feed
-- may now declare its own mapping: which column holds the material, the
-- price, the unit and the price date, and either a currency column or one
-- fixed 3-letter currency (and the same for country). The mapping is
-- validated at registration and the run still rejects every row that has
-- no positive price, no valid currency or no valid date — the mapping only
-- says where to look, it never relaxes validation. Defaults keep every
-- existing feed working unchanged.
ALTER TABLE supplier_feeds ADD COLUMN material_column TEXT NOT NULL DEFAULT 'material';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN price_column TEXT NOT NULL DEFAULT 'price';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN currency_column TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN currency_fixed TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN date_column TEXT NOT NULL DEFAULT 'priceDate';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN unit_column TEXT NOT NULL DEFAULT 'unit';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN country_fixed TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE supplier_feeds ADD COLUMN country_code_fixed TEXT NOT NULL DEFAULT '';
