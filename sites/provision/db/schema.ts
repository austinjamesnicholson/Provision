import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
export const households = sqliteTable('households', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  data: text('data').notNull(),
  revision: integer('revision').notNull().default(1),
});
export const members = sqliteTable('members', {
  userId: text('user_id').primaryKey(),
  householdId: text('household_id').notNull().references(() => households.id),
}, table => [index('members_household_idx').on(table.householdId)]);
export const invites = sqliteTable('invites', {
  tokenHash: text('token_hash').primaryKey(),
  householdId: text('household_id').notNull().references(() => households.id),
  expires: integer('expires').notNull(),
  consumedBy: text('consumed_by'),
}, table => [index('invites_household_idx').on(table.householdId)]);
