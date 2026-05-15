/**
 * Sample input: a "user service" with @graph-* annotations.
 *
 * The point of this file is to show what the input to graph-jsdoc-extractor
 * looks like. Run `pnpm run example` (or `npm run example`) at the repo root
 * to see the parser turn it into NDJSON.
 */

/**
 * @graph-node Function
 * @graph-stack user-service
 * @graph-domain Identity
 * @graph-business Look up a user record by their primary id.
 * @graph-connects users [reads_from, via:id] read a single user row
 */
export function getUserById(id: string): unknown {
  return { id };
}

/**
 * @graph-node Function
 * @graph-stack user-service
 * @graph-domain Identity
 * @graph-business Create a new user row and emit an audit event.
 * @graph-connects users [writes_to, via:id] insert a new user row
 * @graph-connects audit-log [publishes] emit user.created
 */
export function createUser(name: string): unknown {
  return { name };
}

/**
 * @graph-node Class
 * @graph-stack user-service
 * @graph-domain Identity
 * @graph-business Repository wrapper around the users table.
 * @graph-connects none
 */
export class UserRepository {
  /**
   * @graph-business Page through users sorted by createdAt.
   * @graph-connects users [reads_from, 1:N, via:createdAt] paginate users
   */
  list(): unknown[] {
    return [];
  }

  /**
   * @graph-business Soft-delete a user by setting deletedAt.
   * @graph-connects users [writes_to, via:id] soft-delete a single row
   */
  softDelete(id: string): void {
    void id;
  }
}
