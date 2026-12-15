# Notification Module

Owns SMS and email delivery behind adapter interfaces (`SMS_PROVIDER`, `EMAIL_PROVIDER`) with console/mock implementations for local development.
Other modules call this module only through its exported service functions.
