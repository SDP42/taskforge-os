# Vibe Shop

A tiny shop backend generated in one weekend with an AI assistant. (Sample used by TaskForge's Vibe-Code Autopsy.)

Run it with `python app.py --port 8000` and the payment code lives in `src/payments.py`.
Tests: `pytest`. Config is in `config/settings.yaml`.

## Quick example

```python
>>> from shop.cart import Cart
>>> cart = Cart()
>>> cart.add("tee", 499.0, 2)
>>> cart.total()
999.0
```
