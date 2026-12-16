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

StockUp’s customer home opens with a familiar shopping area and a prominent **Build a basket** action. The basket action sits on a frosted hero, with shop discovery directly below. Photography illustrates the secondary groceries shortcut. The merchant side uses the same typography, colours, and controls with a tighter queue and a clear response deadline. The pickup slip connects the two sides with shop, readiness, deadline, and code.

## Colors

Chocolate plum carries the brand, interactive text, and the bottom dock. Golden sand marks the basket action and selected navigation. Sage and clay soften the cream background. Status uses explicit text alongside colour, with blue reserved for the location dot and range.

## Typography

Fraunces is used for display and section headings. DM Sans carries labels, controls, and body copy. Use sentence case and tabular figures for quantities, distances, time remaining and pickup codes. Keep headings at readable proportions, support system text scaling, and wrap titles before reducing type.

## Layout

On phones, the pickup area stays at the top and the bottom bar contains four labeled destinations. Updates are available from the header. Use a one-column reading order on phones and keep the grocery entry accessible at larger text sizes. On larger displays, place browsing and discovery side by side. Wide layouts give discovery its own column. Merchant queues and forms keep a readable maximum width. Keep tap targets at 48 logical units where practical and preserve system gestures, safe areas and keyboard clearance.

## Elevation & Depth

Layer a static sage, clay, and gold gradient beneath translucent cream panels. Carry the same backdrop through launch, all app routes, sheets, and full-screen viewers. Give headers, cards, and data panels a denser cream tint. Keep text fields and action fills opaque. Reserve elevation for actual layered surfaces such as a location sheet. Repeated requests, stores, and replies are rows with stable alignment.

## Shapes

Use modest corner radii for controls, image crops, and the single feature panel. Photos are editorial category cues. A photo must never imply that an item is in stock at a particular shop.

## Components

- **Area switcher:** Show the active pickup area, then saved places, current location, address search and map pinning in a dismissible sheet.
- **Groceries:** Home opens the existing basket builder in the grocery category. Any suggested item is a basket starter. Show orderable information exclusively from existing endpoints.
- **Discovery:** Use a labeled List/Map switch, visible range, and place and shop markers where coordinates exist. Provide a recovery action for missing location, no results and failed fetches. A range change affects search, with shop availability communicated by text.
- **Basket and comparison:** Keep draft recovery, a visible audience summary, and a single send action. Align offered coverage, partial and missing quantities, optional quote, distance and Bharosa across shop replies.
- **Merchant queue and reply:** Put actionable requests ahead of metrics. Show remaining response time, use **Accept all** to fill available quantities for review before sending, support per-item states and show only the available quantity input for Partial. Keep any existing quote optional. Preserve submitted, expired and conflict outcomes.
- **Pickup slip:** Group readiness, deadline, code and directions. Merchant verification and cancellation retain their existing authorization and constraints.
- **Sign-in:** Use a frosted header and a two-step Email and Code indicator above a single-column form. The plum progress line advances when the code step opens and switches instantly with Reduce Motion. Keep sign-in image-free.
- **Feedback and states:** Use size-matched skeletons, a reachable Retry, plain empty-state copy, accessible inline errors and status cues. Keep previous results visible if a refresh fails. Motion follows platform preferences and never gates the first action.
- **Onboarding:** Use selectable role rows, collect the contact name and phone, and disclose optional details on demand. Merchant setup separates the shop name from the pickup address and offers location autofill or manual entry.
- **Merchant home:** Put availability beside the shop name and keep requests and pickups above the expandable performance section. Show unavailable metrics as “Not enough data”.
- **Bottom navigation:** Use a translucent plum dock with fixed tap targets, visible labels, and a moving selection marker. Keep shopper updates in the Home header and merchant updates in the dock.
- **Motion:** Use native stack transitions, short tab crossfades, and motion for setup steps and expandable sections. Follow the device’s Reduce Motion setting.

## Do's and Don'ts

- Use real photos as category cues and existing merchant data for actionable facts.
- Put hierarchy in type, position and action wording. Keep stock, price and collection claims grounded in API responses.
- Prefer shared controls with native semantics and visible focus. Keep destructive and time-sensitive states readable without colour.
