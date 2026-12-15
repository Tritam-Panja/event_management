# Payment Module

Owns payment intents/orders, webhook signature verification (`/api/payments/webhook/`), refunds, and payment gateway adapter interfaces (`PAYMENT_PROVIDER`: `mock` or production provider).
Other modules call this module only through its exported service functions.
