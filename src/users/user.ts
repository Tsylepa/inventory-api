import { users } from '../db/schema.js';

/** The columns that make up a user in API responses. */
export const userColumns = {
  id: users.id,
  username: users.username,
  role: users.role,
};

export type User = Pick<typeof users.$inferSelect, keyof typeof userColumns>;
