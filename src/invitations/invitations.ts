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

/** Matches invitations that can still be used. */
function isPending() {
  return and(
    eq(invitations.used, false),
    gt(invitations.expiresAt, new Date()),
  );
}

export function listPendingInvitations(db: Database) {
  return db
    .select({ id: invitations.id, expiresAt: invitations.expiresAt })
    .from(invitations)
    .where(isPending())
    .orderBy(invitations.id)
    .all();
}

/** Finds an invitation that can still be used. */
export function findPendingInvitation(
  db: Pick<Database, 'select'>,
  code: string,
) {
  return db
    .select({ id: invitations.id })
    .from(invitations)
    .where(and(eq(invitations.codeHash, hashSecret(code)), isPending()))
    .get();
}

export function markInvitationUsed(db: Pick<Database, 'update'>, code: string) {
  db.update(invitations)
    .set({ used: true })
    .where(eq(invitations.codeHash, hashSecret(code)))
    .run();
}

/** Returns false if there is no such pending invitation. */
export function revokeInvitation(db: Database, id: number) {
  const { changes } = db
    .delete(invitations)
    .where(and(eq(invitations.id, id), isPending()))
    .run();
  return changes > 0;
}
