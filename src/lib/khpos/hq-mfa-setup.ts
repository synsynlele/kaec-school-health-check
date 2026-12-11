const defaultName = "KAEC HQ Corporate Access";

type MfaFactor = { id: string; factor_type: string; status: string; friendly_name?: string; created_at?: string };

export function getHqAuthenticator(factors: readonly MfaFactor[]) {
  const totp = factors.filter(factor => factor.factor_type === "totp");
  const preferred = (factor: MfaFactor) => factor.friendly_name === defaultName || factor.friendly_name?.startsWith(defaultName + " (");
  const newest = (items: MfaFactor[]) => items.sort((a, b) =>
    Number(!!preferred(b)) - Number(!!preferred(a)) || (b.created_at ?? "").localeCompare(a.created_at ?? "")
  )[0];
  const verified = newest(totp.filter(factor => factor.status === "verified"));
  const unfinished = newest(totp.filter(factor => factor.status === "unverified" && preferred(factor)));
  const names = new Set(factors.map(factor => factor.friendly_name));
  let setupName = defaultName;
  for (let i = 2; names.has(setupName); i++) setupName = `${defaultName} (${i})`;
  return { verified, unfinished, setupName };
}
