---
name: StockUp
description: Neighbourhood shop discovery, grocery requests and pickup.
colors:
  canvas: "#F7F7F2"
  surface: "#FFFFFF"
  coffee: "#261C15"
  coffee-pressed: "#3E2F24"
  lime: "#C5D86D"
  flame: "#F05D23"
  beige: "#E4E6C3"
  receipt-paper: "#FCFAF2"
  ink: "#261C15"
  muted-ink: "#675C51"
  divider: "#DFDFCF"
  outline: "#8B8577"
  secondary-ink: "#5D5247"
  error: "#B42318"
  error-wash: "#FEECEB"
  urgency: "#B77916"
  urgency-wash: "#FFF2D6"
  success: "#24834D"
  success-wash: "#E6F5EA"
typography:
  display:
    fontFamily: "Manrope"
    fontSize: "1.8125rem"
    fontWeight: 700
    lineHeight: 1.21
    letterSpacing: "-0.025em"
  admin-title:
    fontFamily: "system-ui"
    fontSize: "1.875rem"
    fontWeight: 700
  admin-heading:
    fontFamily: "system-ui"
    fontSize: "1.5rem"
    fontWeight: 700
  body:
    fontFamily: "Manrope"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Manrope"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.43
rounded:
  control: "8px"
  button: "16px"
  console-control: "10px"
  sheet: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  section: "32px"
components:
  primary:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    height: "50px"
  receipt:
    backgroundColor: "{colors.receipt-paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  selected:
    backgroundColor: "{colors.beige}"
    textColor: "{colors.coffee-pressed}"
---

# StockUp design system

## Basket and discovery

The pickup selector anchors Home, followed by the Lime Cream basket action and shop search. The map flexes to the space between discovery controls and the fixed navigation. The radius panel shows the nearby shop count and allows a custom radius. The alternate list view opens the same shop details. Larger text and constrained heights use a scrollable fallback.

## First-time setup

The welcome screen uses the approved lime handshake-basket mark with a Manrope wordmark and a layered neighbourhood storefront illustration. Role choice records a preference until email verification and the server's account response. Shoppers can confirm a pickup area or complete it later. Merchants confirm their shop address and can place a map pin.

Fresh Market uses Lime Cream for primary actions, Coffee Bean for text and icons, Beige for secondary surfaces, and Porcelain for the app background. Tiger Flame is a secondary accent. The blue device marker stays distinct from Coffee Bean storefront pins and the pale pickup circle. The standalone admin console uses its existing Deep Teal theme. Use outlines and whitespace to group fields. The storefront pin, location mark and navigation icons share a restrained stroke weight. Status labels carry meaning alongside colour.

## Receipts and queues

Use receipt paper and dashed rules for order receipts. Use bordered surfaces for lists, offers and pickup administration. Dashed rules mark groups, tabular figures align quantities and times, and notes or unavailable items wrap. Quotes and pickup times appear when provided by the existing flow. The merchant view opens with availability, requests and pickups, with performance below. Admin uses a desktop sidebar and a compact horizontal navigation on smaller screens.

## Motion and accessibility

Motion uses React Native Animated springs for selection and sheet entrances, short easing for content arrivals and the platform's map camera. Animations avoid changing API timing or delaying actions. A shared storefront pin travels from the selected marker or shop row into the sheet header and reverses on close. Drag dismissal follows the gesture. Basket quantities roll when changed. Each receipt opens by itself with vertical scrolling for long orders. The underlying list remains mounted and frozen. The web media query and native Reduce Motion settings suppress decorative movement. Supported mobile platforms give selection feedback and reserve success feedback.

Keep safe areas, platform navigation and large text. Pressable elements carry names and selected states. Test keyboard focus, touch targets and text wrapping at compact widths. See the [direction and interaction references](docs/design/frontend-v2.md).

The application launch reveals the complete approved mark and tagline at the centre of the Porcelain viewport, then hands it off to the measured destination header. The master artwork lives in `mobile/assets/brand/master.png`.
