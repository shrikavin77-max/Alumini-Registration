export async function verify(d) {
  const hash = async (text) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    );
  if (
    !d.seed ||
    Array.from(await hash(d.seed + ":" + d.roster.join(",")), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("") !== d.commitment
  )
    return false;
  let a = d.roster.slice();
  for (const [index, row] of d.rounds.entries()) {
    let k = 0,
      keep = a.length <= 3 ? 1 : Math.max(3, Math.ceil(a.length / 3));
    for (let i = 0; i < keep; i++) {
      let r,
        m = a.length - i;
      do {
        r = new DataView(
          (await hash(d.seed + ":" + (index + 1) + ":" + k++)).buffer,
        ).getUint32(0);
      } while (r >= 2 ** 32 - (2 ** 32 % m));
      let j = i + (r % m);
      [a[i], a[j]] = [a[j], a[i]];
    }
    a.length = keep;
    if (a.join() != row.join()) return false;
  }
  return a.length === 1 && a[0] === d.winner.n;
}
