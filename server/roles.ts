import type {PoolClient} from 'pg'

// The original admin is the only owner. Other accounts can only view reports.
// Derive the role from the immutable login, never from a request body.
export async function installRoles(db:PoolClient){
 await db.query(`ALTER TABLE admins ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS role text GENERATED ALWAYS AS
    (CASE WHEN name='admin' THEN 'owner' ELSE 'analyst' END) STORED`)
}
