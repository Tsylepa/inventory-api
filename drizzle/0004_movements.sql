CREATE TABLE `movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`type` text NOT NULL,
	`quantity_thousandths` integer NOT NULL,
	`note` text,
	`recorded_at` integer NOT NULL,
	`recorded_by` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "movements_type_check" CHECK("movements"."type" IN ('receipt', 'issue')),
	CONSTRAINT "movements_quantity_check" CHECK("movements"."quantity_thousandths" > 0)
);
--> statement-breakpoint
CREATE INDEX `movements_product_id_index` ON `movements` (`product_id`);