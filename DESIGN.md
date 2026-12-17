---
name: StockUp
description: Design system for neighbourhood availability and pickup.
colors:
  plum: "#654C4F"
  canvas: "#F4F0E5"
  gold: "#CEC075"
  ink: "#362327"
  muted-ink: "#634F50"
  surface: "#FFFCF5"
  sage: "#C0CAAD"
  grey-sage: "#9DA9A0"
  clay: "#B26E63"
  divider: "#D7C9BE"
  error: "#B42318"
  urgency: "#744500"
typography:
  display:
    fontFamily: "Fraunces"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Fraunces"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "DM Sans"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "DM Sans"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.4
rounded:
  control: "8px"
  media: "12px"
  feature: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  section: "32px"
components:
  basket-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: "48px"
  button-merchant:
    backgroundColor: "{colors.plum}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: "48px"
---

# StockUp design system

Clay & Golden Sand is shared across StockUp’s customer and merchant Expo flows.

## Overview

StockUp’s customer home opens with a familiar shopping area and a prominent **Build a basket** action. The basket action and grocery photo share a lightly frosted hero, with shop discovery directly below. The merchant side uses the same typography, colours, and controls with a tighter queue and a clear response deadline. The pickup slip connects the two sides with shop, readiness, deadline, and code.

## Colors

Chocolate plum carries the brand, interactive text, and the bottom dock. Golden sand marks the basket action and selected navigation. Sage and clay soften the cream background. Status uses explicit text alongside colour, with blue reserved for the location dot and range.

## Typography

Fraunces is used for display and section headings. DM Sans carries labels, controls, and body copy. Use sentence case and tabular figures for quantities, distances, time remaining and pickup codes. Keep headings at readable proportions, support system text scaling, and wrap titles before reducing type.

## Layout

On phones, the pickup area stays at the top and the shopper bottom bar includes Home, Shops, Lists, Orders, and Account. Updates are available from the Home header. Use a one-column reading order for the Home hero and map and keep the grocery entry accessible at larger text sizes. Keep the Shops directory, merchant queues, and forms within a readable maximum width. Keep tap targets at 48 logical units where practical and preserve system gestures, safe areas and keyboard clearance.

## Elevation & Depth

Set a quiet sage, clay, and gold gradient beneath solid cream content surfaces. Use translucent navigation chrome where the platform supports it, with solid chrome for reduced transparency. Keep text fields and action fills opaque. Repeated requests, stores, and replies are rows with stable alignment.

## Shapes

Use modest corner radii for controls, image crops, and the single feature panel. Photos are editorial category cues. A photo must never imply that an item is in stock at a particular shop.

## Components

- **Area switcher:** Show the active pickup area, then saved places, current location, address search and map pinning in a dismissible sheet.
- **Groceries:** Home opens the existing basket builder in the grocery category. Any suggested item is a basket starter. Show orderable information exclusively from existing endpoints.
- **Discovery:** Keep the shop map below the Home hero and the list in the Shops tab. Put range controls first on Shops, followed by name, availability, and sorting. Home and Shops share the 100 m, 300 m, 500 m, and 1 km presets and custom distance in meters. Map pins and shop rows open the Bharosa score and basket shortcut.
- **Basket and comparison:** Keep draft recovery, a visible audience summary, and a single send action. Align offered coverage, partial and missing quantities, optional quote, distance and Bharosa across shop replies.
- **Merchant queue and reply:** Put actionable requests ahead of metrics. Show remaining response time, use **Accept all** to fill available quantities for review before sending, support per-item states and show only the available quantity input for Partial. Keep any existing quote optional. Preserve submitted, expired and conflict outcomes.
- **Pickup slip:** Group readiness, deadline, code and directions. Merchant verification and cancellation retain their existing authorization and constraints.
- **Sign-in:** Use a cream header and a two-step Email and Code indicator above a single-column form. The plum progress line advances when the code step opens and switches instantly with Reduce Motion. Keep sign-in image-free.
- **Feedback and states:** Use size-matched skeletons, a reachable Retry, plain empty-state copy, accessible inline errors and status cues. Keep previous results visible if a refresh fails. Motion follows platform preferences and never gates the first action.
- **Onboarding:** Use selectable role rows, collect the contact name and phone, and disclose optional details on demand. Merchant setup separates the shop name from the pickup address and offers location autofill or manual entry.
- **Merchant home:** Put availability beside the shop name and keep requests and pickups above the expandable performance section. Show unavailable metrics as “Not enough data”.
- **Navigation:** Use a cream bottom bar with labeled tabs and a moving sage selection marker. At wider window sizes, show the same destinations in a sidebar. Keep shopper updates in the Home header and merchant updates in the tab bar.
- **Motion:** Use native stack transitions, short tab crossfades, and motion for setup steps and expandable sections. The Home hero types and erases its full single-line heading while Home is active. Follow the device’s Reduce Motion setting.

## Do's and Don'ts

- Use real photos as category cues and existing merchant data for actionable facts.
- Put hierarchy in type, position and action wording. Keep stock, price and collection claims grounded in API responses.
- Prefer shared controls with native semantics and visible focus. Keep destructive and time-sensitive states readable without colour.
