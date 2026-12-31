import { and, eq, gt } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { invitations } from '../db/schema.js';
import { createSecret, hashSecret } from '../secrets.js';

const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;

/** Creates an invitation. Its code is returned only here and is not stored. */
export function createInvitation(db: Database) {
  const code = createSecret();
  const { id, expiresAt } = db
    .insert(invitations)
    .values({
      codeHash: hashSecret(code),
      expiresAt: new Date(Date.now() + invitationLifetimeMs),
    })
    .returning()
    .get();
  return { id, code, expiresAt };
}

/** Finds an invitation that can still be used. */
export function findPendingInvitation(
  db: Pick<Database, 'select'>,
  code: string,
) {
  return db
    .select({ id: invitations.id })
    .from(invitations)
    .where(
      and(
        eq(invitations.codeHash, hashSecret(code)),
        eq(invitations.used, false),
        gt(invitations.expiresAt, new Date()),
      ),
    )
    .get();
}

export function markInvitationUsed(db: Pick<Database, 'update'>, code: string) {
  db.update(invitations)
    .set({ used: true })
    .where(eq(invitations.codeHash, hashSecret(code)))
    .run();
}
