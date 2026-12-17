import pg from 'pg'; import fs from 'node:fs'; import { scryptSync, randomBytes } from 'node:crypto';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
await db.query(fs.readFileSync('db/schema.sql','utf8'));
const pass = process.env.DEMO_PASSWORD;
if (pass && !(await db.query('select 1 from users limit 1')).rowCount) {
  const s = randomBytes(16).toString('hex'), h = s+':'+scryptSync(pass,s,32).toString('hex');
  const one = async (q,p) => (await db.query(q+' returning id',p)).rows[0].id;
  const user = (n,e,p,r) => one('insert into users(name,email,phone,password_hash,role) values($1,$2,$3,$4,$5)',[n,e,p,h,r]);
  const owner = await user('صاحب المقهى','demo@stampqr.test',null,'merchant');
  const biz = await one('insert into businesses(owner_id,name) values($1,$2)',[owner,'Café Dream']);
  const card = await one('insert into loyalty_cards(business_id,stamps_required,reward_name) values($1,4,$2)',[biz,'قهوة مجانية']);
  for (const [i,[name,n]] of [['أحمد محمد',3],['سارة علي',1],['خالد يوسف',2]].entries()) {
    const u = await user(name,null,'050000000'+(i+1),'customer');
    const cc = await one('insert into customer_cards(customer_id,loyalty_card_id,stamps) values($1,$2,$3)',[u,card,n]);
    for (let k=0;k<n;k++) await db.query('insert into stamps(customer_card_id,business_id,created_by) values($1,$2,$3)',[cc,biz,owner]);
  }
}
await db.end(); console.log('Database ready');
