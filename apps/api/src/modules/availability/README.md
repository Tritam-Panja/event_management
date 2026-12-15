# Availability Module

Owns `slot_templates` per experience (`start_time`, `end_time`, `default_capacity`), dated slots (`capacity`, `booked_count`, `is_blocked`), and Mumbai service-area pincodes (serviceability and travel charges).
Other modules call this module only through its exported service functions.
