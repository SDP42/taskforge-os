import pytest

from storefront.cart import Cart, item_count, most_expensive_item, subtotal


def make_cart():
    cart = Cart()
    cart.add("TEE", 20.0, 2)
    cart.add("MUG", 12.5, 1)
    return cart


def test_add_merges_quantities():
    cart = make_cart()
    cart.add("TEE", 20.0, 3)
    assert len(cart.items) == 2
    assert cart.items[0].quantity == 5


def test_add_rejects_non_positive_quantity():
    with pytest.raises(ValueError):
        Cart().add("X", 1.0, 0)


def test_remove_and_unknown():
    cart = make_cart()
    cart.remove("MUG")
    assert [i.sku for i in cart.items] == ["TEE"]
    with pytest.raises(KeyError):
        cart.remove("NOPE")


def test_subtotal():
    assert subtotal(make_cart()) == 52.5
    assert subtotal(Cart()) == 0.0


def test_item_count():
    assert item_count(make_cart()) == 3


def test_most_expensive_item():
    cart = make_cart()
    assert most_expensive_item(cart) == "TEE"
    cart.add("LAMP", 45.0, 1)
    assert most_expensive_item(cart) == "LAMP"
    assert most_expensive_item(Cart()) is None
