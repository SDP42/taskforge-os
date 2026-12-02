import { test } from "node:test";
import assert from "node:assert/strict";
import { cartTotal, discount } from "../src/price.js";

test("cart total", () => {
  assert.equal(cartTotal([{ price: 499, qty: 2 }, { price: 199, qty: 1 }]), 1197);
});

test("diwali code", () => {
  assert.equal(discount(1000, "DIWALI10", false, "IN", false), 900);
});
