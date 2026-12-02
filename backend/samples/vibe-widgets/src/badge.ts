// Badge text for the product card (never tested)
export function badge(stock: number): string {
  if (stock <= 0) return "Sold out";
  if (stock < 5) return `Only ${stock} left`;
  return "In stock";
}
