import { createSign } from 'node:crypto';
import { q } from './db';
const e = process.env, pem = (v?: string) => v?.replace(/\\n/g, '\n');
const b64 = (o: object | Buffer) => Buffer.from(o instanceof Buffer ? o : JSON.stringify(o)).toString('base64url');
export const googleReady = () => !!(e.GOOGLE_WALLET_ISSUER_ID && e.GOOGLE_SERVICE_ACCOUNT_EMAIL && e.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
export const appleReady = () => !!(e.APPLE_PASS_TYPE_ID && e.APPLE_TEAM_ID && e.APPLE_CERTIFICATE && e.APPLE_PRIVATE_KEY && e.APPLE_WWDR);
export const rs256 = (head: object, body: object, key: string) => {
  const t = `${b64(head)}.${b64(body)}`;
  return `${t}.${createSign('RSA-SHA256').update(t).sign(key).toString('base64url')}`;
};
export async function cardData(id: number, customerId?: number) {
  const [d] = await q(`select cc.id,cc.stamps,cc.completed,u.name,b.id biz,b.name biz_name,l.reward_name reward,l.stamps_required total
    from customer_cards cc join users u on u.id=cc.customer_id join loyalty_cards l on l.id=cc.loyalty_card_id join businesses b on b.id=l.business_id
    where cc.id=$1 and ($2::int is null or cc.customer_id=$2)`, [id, customerId ?? null]);
  return d as { id: number; stamps: number; completed: boolean; name: string; biz: string; biz_name: string; reward: string; total: number } | undefined;
}
const url = (d: { biz: string }) => `${e.APP_URL}/c/${d.biz}`;
export const googleIds = (d: { id: number; biz: string }) => ({ cls: `${e.GOOGLE_WALLET_ISSUER_ID}.stampqr_${d.biz.replace(/-/g, '')}`, obj: `${e.GOOGLE_WALLET_ISSUER_ID}.card_${d.id}` });
function googleObject(d: NonNullable<Awaited<ReturnType<typeof cardData>>>) {
  const { cls, obj } = googleIds(d);
  return { id: obj, classId: cls, state: 'ACTIVE', accountName: d.name, accountId: `SQR-${d.id}`,
    loyaltyPoints: { label: 'الملصقات', balance: { string: `${d.stamps} / ${d.total}` } },
    textModulesData: [{ id: 'reward', header: 'المكافأة', body: d.completed ? `${d.reward} ✓ جاهزة` : `${d.reward}. المتبقي ${d.total - d.stamps}` }],
    barcode: { type: 'QR_CODE', value: url(d), alternateText: `SQR-${d.id}` } };
}
export async function googleSaveUrl(d: NonNullable<Awaited<ReturnType<typeof cardData>>>) {
  const { cls, obj } = googleIds(d);
  const jwt = rs256({ alg: 'RS256', typ: 'JWT' }, { iss: e.GOOGLE_SERVICE_ACCOUNT_EMAIL, aud: 'google', typ: 'savetowallet', origins: [e.APP_URL],
    payload: { loyaltyClasses: [{ id: cls, issuerName: 'StampQR', programName: d.biz_name, reviewStatus: 'UNDER_REVIEW', programLogo: { sourceUri: { uri: `${e.APP_URL}/logo.png` } } }], loyaltyObjects: [googleObject(d)] } }, pem(e.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)!);
  await q("insert into wallet_passes(customer_card_id,platform,wallet_object_id) values($1,'google',$2) on conflict(customer_card_id,platform) do nothing", [d.id, obj]);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}
export async function appleBuffer(d: NonNullable<Awaited<ReturnType<typeof cardData>>>) {
  const { PKPass } = await import('passkit-generator');
  const icon = (await import('node:fs')).readFileSync('public/logo.png');
  const pass = new PKPass({ 'icon.png': icon, 'logo.png': icon }, { wwdr: pem(e.APPLE_WWDR)!, signerCert: pem(e.APPLE_CERTIFICATE)!, signerKey: pem(e.APPLE_PRIVATE_KEY)! },
    { formatVersion: 1, passTypeIdentifier: e.APPLE_PASS_TYPE_ID!, teamIdentifier: e.APPLE_TEAM_ID!, serialNumber: `card-${d.id}`, organizationName: 'StampQR',
      description: `${d.biz_name} loyalty card`, logoText: d.biz_name, backgroundColor: 'rgb(23,20,16)', foregroundColor: 'rgb(251,245,230)', labelColor: 'rgb(233,185,73)' });
  pass.type = 'storeCard';
  pass.primaryFields.push({ key: 'stamps', label: 'الملصقات', value: `${d.stamps} / ${d.total}` });
  pass.secondaryFields.push({ key: 'reward', label: 'المكافأة', value: d.completed ? `${d.reward} ✓` : d.reward }, { key: 'name', label: 'العميل', value: d.name });
  pass.setBarcodes({ format: 'PKBarcodeFormatQR', message: url(d), messageEncoding: 'iso-8859-1', altText: `SQR-${d.id}` });
  await q("insert into wallet_passes(customer_card_id,platform,wallet_object_id) values($1,'apple',$2) on conflict(customer_card_id,platform) do nothing", [d.id, `card-${d.id}`]);
  return pass.getAsBuffer();
}
// Re-syncs Google passes after any change. Apple passes would need the PassKit web service plus APNs (not built).
export async function syncWallet(id: number) {
  try {
    if (!googleReady()) return;
    const [w] = await q("select 1 from wallet_passes where customer_card_id=$1 and platform='google'", [id]);
    const d = w && await cardData(id);
    if (!d) return;
    const now = Math.floor(Date.now() / 1e3);
    const assertion = rs256({ alg: 'RS256', typ: 'JWT' }, { iss: e.GOOGLE_SERVICE_ACCOUNT_EMAIL, scope: 'https://www.googleapis.com/auth/wallet_object.issuer', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, pem(e.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)!);
    const t = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })).json();
    const { loyaltyPoints, textModulesData } = googleObject(d);
    const r = await fetch(`https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${googleIds(d).obj}`, { method: 'PATCH', headers: { authorization: `Bearer ${t.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ loyaltyPoints, textModulesData }) });
    if (r.ok) await q("update wallet_passes set last_synced_at=now(),updated_at=now() where customer_card_id=$1 and platform='google'", [id]);
  } catch (err) { console.error('wallet sync failed', err); }
}
