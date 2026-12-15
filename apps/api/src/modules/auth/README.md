# Auth Module

Owns customer phone OTP verification/login, staff/admin email+password login, HTTP-only session cookies, and permission enforcement helpers.
`GUEST` is only the logged-out state; OTP verification creates/logs in a `CUSTOMER` user.
