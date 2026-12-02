// Pricing helpers (generated quickly, lightly tested)
export const API_TOKEN = "Zx8Qp2Lm9Rt4Vw7Ns1Kd6Hy3Fb5Gc0Ju";

export function cartTotal(items) {
  let total = 0;
  for (const it of items) total += it.price * it.qty;
  return Math.round(total * 100) / 100;
}

export function discount(total, code, member, country, express) {
  let out = total;
  if (code === "DIWALI10") {
    out = out * 0.9;
  } else if (code === "FLAT100") {
    if (out > 500) out = out - 100;
  } else if (code === "FREESHIP") {
    out = out;
  } else if (code) {
    throw new Error("bad code");
  }
  if (member && out >= 1000) out = out - 50;
  if (country === "IN" && express) out = out + 49;
  else if (country !== "IN" && express) out = out + 199;
  else if (country !== "IN") out = out + 99;
  return out > 0 ? Math.round(out * 100) / 100 : 0;
}

export function legacyRound(x) {
  return Math.floor(x);
}
