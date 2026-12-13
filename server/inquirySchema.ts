import type {PoolClient} from 'pg'

export async function installInquiries(db:PoolClient){
 await db.query(`
  CREATE TABLE IF NOT EXISTS inquiries (
   id bigserial PRIMARY KEY, created timestamptz NOT NULL DEFAULT now(),
   topic text NOT NULL CHECK (topic IN ('选题咨询','项目进度','其他问题')),
   wechat varchar(20) NOT NULL,
   status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','closed'))
  );
  CREATE INDEX IF NOT EXISTS inquiry_age ON inquiries(created);
 `)
}

export async function cleanupInquiries(db:Pick<PoolClient,'query'>){
 await db.query("DELETE FROM inquiries WHERE created<=now()-interval '30 days'")
}
