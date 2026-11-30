CREATE TABLE `articles` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`created_by` text,
	`updated_by` text,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`price_cents` integer,
	`tax_code` text NOT NULL,
	`split_tax_code` text,
	`split_bp` integer,
	`invoice_text` text DEFAULT '' NOT NULL,
	`posting_rule` text NOT NULL,
	`free_price` integer DEFAULT false NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `articles_code_uq` ON `articles` (`code`);