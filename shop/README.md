# TestMart – a practice store for UI test automation

TestMart is a fake shopping site built to write automated UI tests against. It runs entirely in the browser: there is no backend, and no real orders or payments are processed.

- **Live URL (after merge):** `https://www.epowell.net/shop/`
- **Run locally:** `python3 -m http.server 8000` from the repo root, then open `http://localhost:8000/shop/`

State is kept in the browser: the login lives in `sessionStorage`, and the cart, stock, orders and test settings live in `localStorage` (keys prefixed `tm_`). Use **Test Settings → Reset app state**, or a fresh browser context, to start each test clean.

Every interactive element has a `data-testid` attribute. Page-level messages always appear in `[data-testid="alert"]`, with the text in `[data-testid="alert-message"]`, and the type (`error`, `success`, `info`, `warning`) in the `data-alert-type` attribute.

## Accounts

The password for every account is `Password123!`.

| Username | Behavior |
|---|---|
| `standard_user` | Everything works |
| `locked_user` | Login fails: "Sorry, this account has been locked…" |
| `expired_user` | Login fails: "Your password has expired…" |
| `cart_error_user` | Every add to cart fails: "Unable to add item to cart. Please try again later." |
| `checkout_fail_user` | Placing an order fails: "We were unable to process your order… (Error code: ORD-500)" |
| `slow_user` | 2 second delay on login, add to cart, and checkout |

### Login failure paths

| Input | Message |
|---|---|
| Both fields empty | Username and password are required. |
| Username empty | Username is required. |
| Password empty | Password is required. |
| Unknown username | Invalid username or password. |
| Known username, wrong password | Invalid username or password. N attempts remaining. |
| 3rd wrong password (per browser session) | Too many failed login attempts. This account is temporarily locked. |
| Any page visited while logged out | Redirects to login: "You must be logged in to view that page." |

## Products

| ID | Product | Notes |
|---|---|---|
| 101 | Wireless Headphones | In stock (25) |
| 102 | Smart Watch | In stock (10) |
| 103 | 4K Action Camera | **Out of stock**, button disabled |
| 104 | USB-C Charging Cable | In stock (100) |
| 201 | Cotton T-Shirt | In stock (50) |
| 202 | Running Shoes | **Low stock (2)**: adding a 3rd fails with "Only 2 of … available" |
| 203 | Winter Jacket | **Out of stock** |
| 301 | Coffee Maker | In stock (15) |
| 302 | Desk Lamp | In stock (30) |
| 303 | Glitched Blender | **Always fails** to add to cart |
| 401 | Paperback Novel | In stock (40) |
| 402 | Cookbook | In stock (8) |

Other cart rules: you can buy at most 10 of each item, and placing an order reduces stock.

## Checkout

**Test cards** (any future MM/YY expiry, any 3–4 digit CVV):

| Card number | Result |
|---|---|
| `4111 1111 1111 1111` | Success |
| `5555 5555 5555 4444` | Success |
| `4000 0000 0000 0002` | Your card was declined. |
| `4000 0000 0000 9995` | Payment failed: insufficient funds. |
| `4000 0000 0000 0119` | An error occurred while processing your payment. |
| Any other 16 digits | Declined |

**Promo codes:** `SAVE10` (10% off), `FREESHIP` (free shipping), `EXPIRED` ("This promo code has expired."), anything else ("Invalid promo code.").

**Field validation:** every field is required. Email must be valid, ZIP must be `12345` or `12345-6789`, the card must have 16 digits, expiry must be MM/YY and not in the past, and CVV must be 3–4 digits.

Shipping is $5.99 standard (free over $100) or $19.99 express. Tax is 8%.

## Test Settings page (`settings.html`)

| Setting | Effect |
|---|---|
| Extra delay (ms) | Adds latency to every action, for testing waits and spinners |
| Make every add to cart fail | Simulates a cart service outage |
| Make every order fail | Simulates a server error at checkout |
| Sell out first cart item during checkout | The next order attempt fails because an item "just sold out"; the cart then shows that item as out of stock and blocks checkout. Runs once. |
| Force items out of stock | Marks any product out of stock. Items already in a cart show a warning, and checkout is blocked. |
| Reset app state | Clears the cart, stock changes, orders and settings |

## Pages

`index.html` (login) · `products.html` · `product.html?id=N` · `cart.html` · `checkout.html` · `confirmation.html?order=ID` · `orders.html` · `settings.html`
