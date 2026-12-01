"""Entry point."""
from shop.cart import Cart
from shop.payments import process_order

if __name__ == "__main__":
    c = Cart()
    c.add("tee", 499.0, 2)
    print(process_order(c, "UPI", "IN", coupon="DIWALI10"))
