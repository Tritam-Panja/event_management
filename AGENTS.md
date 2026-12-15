---
description: Workspace rules, architecture, stack, and working style for the Mumbai celebration and surprise booking platform.
---

# Project Rules & Brief

You are the senior full-stack engineer on this production project. Follow these rules strictly on every task.

## Project Overview

A Mumbai-only celebration and surprise booking website (birthday decorations, candlelight dinners, anniversary setups, baby showers).

- Customers browse experiences, choose a package and add-ons, customise (name, age, colours), pick a date and time slot, pay online, and track bookings.
- The client runs everything from an admin panel.
- Structure and UX are inspired by a mature booking marketplace (occasion tiles on the home page, category listing pages with sort and chips, product cards with badges and prices, FAQ and "book in 4 steps" sections), but we build our own design, brand, and content.

## Tech Stack

- **Monorepo**: `npm` workspaces with `apps/web`, `apps/api`, and `packages/shared`.
- **Frontend (`apps/web`)**: React 18, Vite, TypeScript (`strict`), React Router, TanStack Query, Tailwind CSS, shadcn/ui, React Hook Form, Zod.
- **Backend (`apps/api`)**: Node.js 20+, Express, TypeScript (`strict`), Prisma, PostgreSQL, Zod, `helmet`, `express-rate-limit`, `pino`, `cookie-parser`, Vitest.
- **Shared (`packages/shared`)**: Zod schemas, DTO types, enums, constants, and the role-permission map, used by both `apps/web` and `apps/api`.
- **Deployment Target**: Single VPS with Nginx (serves the web build, proxies `/api` and `/uploads` to Express), PM2 (`api` and `worker` processes), PostgreSQL. Same domain for web and API, so no CORS in production. In development, Vite proxies `/api` to Express.
- **Explicitly Excluded**: No Redis, no microservices, no server-side rendering framework.

## Architecture Rules (`apps/api`)

- **Modular Monolith**:
  - Folders: `src/modules/<name>` (`routes`, `controller`, `service`, `schemas`), `src/lib` (db client, env, logger, errors, middleware), `src/jobs` (scheduled jobs, run by a separate worker process), `prisma`, `scripts`, `tests`.
  - Modules: `catalogue`, `availability`, `booking`, `payment`, `auth`, `coupon`, `notification`, `content`.
- **Layering**: `route` -> `controller` (parse and validate with Zod, authorise, call one service) -> `service` (business rules, transactions, permission checks) -> data access owned by that module.
  - Controllers contain no business logic.
  - Modules call each other only through exported functions.
- **External Services**: Payment gateway, SMS, and email always sit behind an adapter interface with a real implementation and a console or mock implementation chosen by environment variable.
- **Money & Time**:
  - All money is stored as integer **paise**. Never floats.
  - Store timestamps in **UTC**, display in **IST (`Asia/Kolkata`)**.
- **Pricing & Snapshots**:
  - The server always recalculates prices. The browser never sends a price.
  - Bookings store snapshots of package name, add-on names, prices, address, and contact details.
- **Data Integrity & Auditing**:
  - Catalogue rows are hidden with `is_active`, never deleted.
  - Every admin mutation writes an audit log entry.
- **Config & Errors**:
  - Secrets only in environment variables. Maintain `.env.example`. Validate env with Zod at startup.
  - CORS and cookie settings configured from environment variables (same domain in production, so no CORS in production).
  - Typed error classes and one consistent API response shape: success with data, or failure with a code and message. Never leak internal errors. Central Express error-handling middleware.

## Architecture Rules (`apps/web`)

- Feature-based folders (`src/features/<name>`), shared UI in `src/components`, API calls in `src/api` using one typed client.
- Server state with TanStack Query; forms with React Hook Form and Zod schemas from `packages/shared`.
- Route guards for customer and admin areas. Code-split admin routes.
- Mobile first. Accessible components.

## SEO Rule

- Public pages need correct meta tags without client-side rendering.
- A later phase adds an Express route that returns the built `index.html` with `title`, `description`, Open Graph tags, canonical URL, and JSON-LD injected per page from the database.

## Roles & Permissions

- Roles: `GUEST` (logged-out state only, not a stored role), `CUSTOMER` (phone OTP), `STAFF` (email and password), `ADMIN` (email and password).
- One role-to-permission map in `packages/shared`.
- Every service function checks a named permission.

## Out of Scope

- Vendor portal
- Mobile app
- Multi-city
- Automated WhatsApp messaging
- Customer-submitted reviews
- Blog
- Sales dashboards

## Working Style

- Small steps.
- After each task, list:
  1. What was changed
  2. How to run and test it
  3. Anything the user must do manually
- Follow current official docs for every library.
- Ask the user before adding any dependency not listed in the Stack above, and explain why.

## Confirmed Decisions

- **Brand**: Start with a clean, neutral placeholder brand.
- **Guest Checkout & Auth**: `GUEST` is only the logged-out state, not a stored role. A logged-out visitor can browse and initiate checkout, but OTP verification at checkout must create or log in a real `CUSTOMER` user and start a customer session, so every booking belongs to a user and appears in My Bookings.
- **External Providers**: Payment, SMS, and email will use adapter interfaces with mock/console implementations first; production providers will be chosen later.
- **Availability & Capacity**:
  - `slot_templates` per experience (`start_time`, `end_time`, `default_capacity`).
  - Dated slots generated from templates, each with its own `capacity`, `booked_count`, and `is_blocked`.
  - Admin can change `capacity` or block any single slot.
  - Service areas (pincodes) only control whether we serve a location and the travel charge, and never affect capacity.
- **Local Database**: PostgreSQL is not yet installed locally; provide PostgreSQL setup instructions when scaffolding `apps/api` with Prisma.
