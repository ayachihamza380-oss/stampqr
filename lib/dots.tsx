export const Dots = ({ n, total }: { n: number; total: number }) =>
  <><div className="dots" aria-hidden>{Array.from({ length: total }, (_, i) => <span key={i} className={i < n ? 'dot on' : 'dot'} />)}</div>
  <p dir="ltr" style={{ textAlign: 'center' }}>{n} / {total}</p></>;
