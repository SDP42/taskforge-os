from shop.cart import Cart


def test_total():
    c = Cart()
    c.add("tee", 499.0, 2)
    c.add("cap", 199.0)
    assert c.total() == 1197.0
