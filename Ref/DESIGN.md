# DESIGN.md --- Voltix-Inspired Electronics E-Commerce Design System

> **Document purpose:** Primary visual and UX blueprint for designing an
> original, premium electronics e-commerce storefront.\
> **Reference analyzed:** User-uploaded screenshot of the "Voltix"
> electronics storefront (736 × 1307 px).\
> **Design status:** Discovery and specification only. This document
> does not contain implementation code.

------------------------------------------------------------------------

## 0. How to read this specification

This document separates evidence into three categories:

-   **Visible:** Directly observable in the supplied screenshot.
-   **Estimate:** Approximate measurements, colours, typography, or
    proportions inferred by visually inspecting the screenshot. They are
    starting points, not extracted source design tokens.
-   **Recommendation:** A proposed improvement or implementation
    decision for the new store. It is not a claim about the reference
    site's hidden behaviour.

The screenshot is a tall, narrow image of a complete storefront. It
shows the page at one viewport and one scroll position; it does **not**
prove the exact desktop, tablet, or mobile breakpoints, animation
timings, hover states, menu behaviour, or underlying component
implementation. Those are specified below as recommended behaviour.

## 1. Design philosophy and visual direction

### 1.1 Reference identity

**Visible:** The reference presents an electronics and smart-device
retailer named "Voltix." Its identity combines a dark technology-led
hero with a bright, white shopping interface. It feels modern,
accessible, product-focused, and promotional rather than ultra-luxury.

Core visual characteristics:

-   High-contrast dark navy hero against a predominantly
    white/light-grey page.
-   Strong, bold sans-serif headings with compact section titles.
-   Blue as the primary interactive and technology accent.
-   Product photography is the main visual content; product cards are
    compact and information-dense.
-   Repeated horizontal section patterns make the long page easy to
    scan.
-   Dark footer visually closes the experience and echoes the hero.
-   Trust benefits, shipping/returns information, and support are
    surfaced near the bottom.

### 1.2 Recommended direction for the new brand

Use the reference as a structural and stylistic starting point, not as a
template to reproduce pixel-for-pixel.

**Direction: "Confident Modern Tech Marketplace."**

The new brand should feel: - Technologically current without looking
like a gaming-only site. - Premium through consistent spacing, crisp
photography, restrained colour, and clear hierarchy. - Commercially
useful: users should quickly find categories, compare products,
understand prices, and add items to the cart. - Trustworthy: delivery,
returns, payment security, customer support, and product authenticity
should be easy to discover. - Distinctive: create a new brand mark,
original hero composition, unique campaign copy, and original product
imagery.

Avoid copying the Voltix name, logo, exact slogan, banner artwork,
product names, or exact content arrangement. Build a recognisable
identity of your own.

### 1.3 Experience principles

1.  **Product first:** Product imagery and essential product information
    receive the strongest attention.
2.  **Clear choices:** Categories, filters, sorting, and search should
    be predictable.
3.  **Visible value:** Price, discount, rating, delivery, and return
    information should be easy to scan.
4.  **Low-friction shopping:** Keep add-to-cart, wishlist, and cart
    access obvious.
5.  **Trust at decision points:** Place reassurance near product
    purchase actions, checkout, and the footer.
6.  **Motion with purpose:** Animation confirms actions or guides
    attention; it must not delay shopping.
7.  **Responsive by design:** Preserve the hierarchy on small screens
    rather than shrinking desktop layouts.

------------------------------------------------------------------------

## 2. Screenshot anatomy and page structure

### 2.1 Overall composition

**Visible:** The screenshot is a vertically stacked storefront with
these major regions, in order:

1.  Thin dark announcement/utility strip.
2.  White primary header with logo, navigation, search, account, and
    cart.
3.  Wide dark-blue promotional hero carousel.
4.  "Shop by Category" row of category tiles.
5.  "Featured Collections" row of three image-led promotional cards.
6.  Two wider promotional campaign banners arranged side-by-side.
7.  "Trending Now" product-card row.
8.  Four-item service/trust strip.
9.  Newsletter/community subscription panel.
10. Dark multi-column footer and bottom legal bar.

**Estimate:** At the screenshot's 736 px image width, the main content
has roughly 36--40 px side margins in several sections. The page uses a
centred content area with consistent alignment. The hero spans almost
the full available width.

### 2.2 Recommended information architecture

Keep the same broad shopping journey, but adapt the sections to the
actual catalogue:

-   Announcement bar
-   Main header
-   Hero / campaign carousel
-   Shop by category
-   Featured collections or curated edits
-   Promotional campaign tiles
-   Best sellers / trending products
-   Trust and service benefits
-   Newsletter / community signup
-   Footer

Recommended optional additions, if supported by the business: - Recently
viewed products - New arrivals - Brand partners - Buying guides or
comparison content - Customer reviews or editorial recommendations

Do not add every optional section automatically. Prioritise useful
merchandising and avoid an excessively long homepage.

### 2.3 Content hierarchy

Use this priority order:

1.  Brand and primary navigation.
2.  Main campaign headline and primary CTA.
3.  Category discovery.
4.  Featured promotions.
5.  Product discovery with price and rating.
6.  Trust reassurance.
7.  Newsletter and supporting links.

Each section should have a short, clear heading. "View all" links should
be visually secondary to the section title but still easy to find.

------------------------------------------------------------------------

## 3. Colour system

The screenshot visually suggests a palette built around white,
near-black, navy, and saturated blue. The values below are
**estimated/recommended tokens**, not sampled exact pixel values.

### 3.1 Core palette

  ------------------------------------------------------------------------------
  Token                    HEX               Intended use      Status
  ------------------------ ----------------- ----------------- -----------------
  `color-brand-primary`    `#1769D2`         Primary links,    Estimate /
                                             active states,    recommendation
                                             key CTAs          

  `color-brand-deep`       `#0B2A50`         Hero depth, dark  Estimate /
                                             blue panels       recommendation

  `color-brand-navy`       `#071827`         Hero/footer dark  Estimate /
                                             base              recommendation

  `color-brand-hover`      `#0F55B5`         Hover/pressed     Recommendation
                                             primary actions   

  `color-text-primary`     `#17191D`         Main headings and Estimate
                                             body text         

  `color-text-secondary`   `#5E6672`         Supporting        Recommendation
                                             descriptions      

  `color-text-muted`       `#858D98`         Metadata and      Recommendation
                                             secondary labels  

  `color-surface`          `#FFFFFF`         Main page surface Visible /
                                                               estimate

  `color-surface-subtle`   `#F5F7FA`         Category tiles    Estimate
                                             and soft panels   

  `color-border`           `#E5E9EF`         Dividers, card    Recommendation
                                             outlines, inputs  

  `color-success`          `#218653`         In-stock and      Recommendation
                                             success feedback  

  `color-warning`          `#E6A23C`         Low-stock or      Recommendation
                                             caution states    

  `color-danger`           `#D83B45`         Errors and        Recommendation
                                             destructive       
                                             actions           

  `color-rating`           `#F4B400`         Star ratings      Estimate
  ------------------------------------------------------------------------------

### 3.2 Colour usage rules

-   Use white as the default shopping surface.
-   Use very light cool grey to distinguish category tiles, card groups,
    and input areas.
-   Reserve saturated blue for actions, active navigation, links, and
    selected indicators.
-   Use deep navy for the hero, selected campaign banners, and footer.
-   Do not use blue for every decorative element; preserve its meaning
    as an interaction cue.
-   Use black or near-black buttons for selected high-contrast actions
    only if the visual system consistently supports them.
-   Ensure text and controls meet WCAG contrast requirements; do not
    rely on colour alone to communicate status.

### 3.3 Hero colour treatment

**Visible:** The hero has a dark navy-to-blue atmosphere, bright white
text, product imagery, and a subtle cinematic environment.

**Recommendation:** Use a restrained horizontal or radial navy/blue
gradient behind original product photography. Add a dark overlay only
where required for text contrast. Avoid strong glow effects that compete
with product details.

------------------------------------------------------------------------

## 4. Typography system

### 4.1 Typeface direction

**Visible:** The reference uses a modern sans-serif family with bold
display headings, compact navigation, and small product metadata. The
exact font cannot be identified from the screenshot.

**Recommended font pairing:** - Primary: **Inter** for navigation, body
copy, prices, labels, and controls. - Optional display alternative:
**Manrope** for headings if a slightly more characterful tech identity
is desired.

Use one family throughout if simplicity and consistency are priorities.
Fonts should be loaded from a reliable source and include suitable
weights.

### 4.2 Type scale

The following values are **recommended starting estimates** and should
be tuned after visual QA.

  Role                      Desktop size   Mobile size     Weight   Line height
  ----------------------- -------------- ------------- ---------- -------------
  Hero headline                44--56 px     32--38 px   700--800    1.02--1.12
  Page/section heading         24--30 px     21--24 px        700           1.2
  Campaign card heading        20--24 px     18--21 px        700          1.15
  Product title                14--16 px     14--15 px        600          1.35
  Price                        16--18 px     16--18 px        700           1.2
  Body copy                    14--16 px     14--16 px        400           1.5
  Navigation                   13--14 px     14--16 px   500--600           1.2
  Eyebrow / metadata           10--12 px     10--12 px   500--600           1.3
  Button label                 13--14 px     14--15 px        600             1

### 4.3 Typography rules

-   Use sentence case for most navigation and section headings.
-   Use uppercase only for small eyebrow labels such as "NEW ARRIVALS."
-   Keep hero headline to approximately two or three short lines.
-   Product titles should have a consistent line limit to prevent uneven
    card heights.
-   Distinguish price from original price using weight and colour, not
    size alone.
-   Avoid overly tight body line-height and very small text on mobile.

------------------------------------------------------------------------

## 5. Spacing, grid, and alignment system

All values in this section are **recommended design tokens**, not exact
measurements from the screenshot.

### 5.1 Spacing scale

Use a consistent 4 px base scale:

  Token          Value
  ------------ -------
  `space-1`       4 px
  `space-2`       8 px
  `space-3`      12 px
  `space-4`      16 px
  `space-5`      20 px
  `space-6`      24 px
  `space-8`      32 px
  `space-10`     40 px
  `space-12`     48 px
  `space-16`     64 px
  `space-20`     80 px

### 5.2 Content width and grid

**Visible:** Sections align to a shared left/right content boundary.
Product and category items are arranged in horizontal grids.

**Recommendation:** - Maximum content width: 1280 px. - Wide hero may
use the full viewport width. - Main content side padding: 32--40 px on
desktop, 24 px on tablet, 16 px on mobile. - Desktop product grid: 5 or
6 columns only when card width remains comfortable; otherwise use 4. -
Category row: 6--7 items on wide desktop; horizontally scrollable or
wrapped on smaller widths. - Featured collection cards: 3 columns on
desktop, 2 on tablet, 1 on narrow mobile. - Use consistent 16--24 px
gaps between cards and 32--48 px between major sections.

### 5.3 Alignment rules

-   Align section headings and their "View all" actions on one baseline.
-   Align product image, title, rating, price, and CTA consistently
    within each card.
-   Use consistent image containers so products do not jump in size.
-   Avoid mixing arbitrary card heights in the same row.
-   Maintain a clear distinction between section spacing and
    card-internal padding.

------------------------------------------------------------------------

## 6. Header, announcement bar, and navigation

### 6.1 Announcement strip

**Visible:** A thin dark strip at the very top contains short
service/promotional messages separated by vertical dividers. Currency
and language controls appear toward the right.

**Recommended specification:** - Desktop height: approximately 28--34
px. - Background: near-black/navy. - Text: white or cool light grey,
approximately 10--12 px. - Keep messages concise: shipping threshold,
returns window, or current offer. - Currency/language selectors should
be keyboard accessible and clearly labelled. - On mobile, show one
priority message or a slow, user-controllable rotating message; do not
cram all utility links into a tiny strip.

### 6.2 Primary header

**Visible:** A white header contains brand logo at left, primary
navigation, a search field, account icon, and cart icon with a small
count badge.

**Recommended specification:** - Desktop height: approximately 64--76
px. - White surface with subtle bottom border or very light shadow. -
Logo aligned left; navigation follows; search and account/cart controls
align right. - Navigation items: Home, Shop, Categories, Deals, Support
(adapt names to actual information architecture). - Active page
indicated with a thin blue underline or small blue marker. - Search
field should be prominent enough to use, with placeholder text and a
clear search action. - Cart badge should show item count and have an
accessible name. - Use consistent icon stroke weight and 20--22 px icon
sizing.

### 6.3 Menus and search

**Not visible:** The screenshot does not show an opened dropdown, mega
menu, search suggestions, or mobile navigation.

**Recommended inferred behaviour:** - Categories opens a structured mega
menu on desktop, with grouped category links and optional featured
collection. - Shop may open a catalogue overview or navigate to the main
listing page. - Search supports suggestions, recent searches, and
product matches when available. - Search should work with keyboard
navigation and Escape to close suggestions. - On mobile, use a menu
drawer or full-screen navigation panel; keep search easy to reach. - Do
not make hover the only way to access navigation.

### 6.4 Sticky behaviour

**Recommendation:** The primary header may become sticky after the
announcement strip scrolls away. Keep it compact and avoid covering page
content. This behaviour is inferred, not shown in the screenshot.

------------------------------------------------------------------------

## 7. Hero and promotional banners

### 7.1 Main hero

**Visible:** A wide, dark hero has left-aligned eyebrow text, a large
two-line white headline, short supporting copy, a rounded light CTA,
small trust/feature indicators, and large electronics product imagery
concentrated on the right. Small carousel pagination indicators appear
near the bottom centre.

**Recommended layout:** - Desktop: two-column composition, approximately
42% text / 58% imagery. - Hero height: approximately 360--480 px on
desktop, depending on image and content. - Text block vertically centred
with a controlled maximum width. - Product image should be the focal
point and should not obscure text. - Include one primary CTA; optional
secondary link only if it has a clear purpose. - Use an original
campaign title and original product composition. - If using a carousel,
provide previous/next controls, visible pagination, pause behaviour for
auto-rotation, and respect reduced-motion settings.

**Mobile adaptation:** - Stack text above or over a carefully cropped
image. - Keep headline and CTA visible without requiring a long
scroll. - Use a shorter hero height and avoid placing important text
over visually busy product imagery. - Consider a static hero rather than
an auto-rotating carousel on mobile.

### 7.2 Featured collection cards

**Visible:** Three landscape image cards use dark or photographic
backgrounds, short white headings, concise supporting copy, and
pill-shaped CTAs. One card uses a brighter lifestyle photograph.

**Recommendation:** - Desktop: three equal cards. - Tablet: two columns,
with the third card below or a horizontal scroll row. - Mobile: one card
per row or a horizontal snap carousel. - Use a consistent card ratio
around 1.45:1 to 1.7:1. - Apply a local dark gradient behind text when
needed. - Keep copy short and CTA placement consistent.

### 7.3 Campaign banners

**Visible:** Two wide promotional panels appear side-by-side: a light
offer panel and a dark blue gaming panel. Each has a headline,
supporting copy, CTA, and product imagery.

**Recommendation:** - Use two-column desktop layout with balanced visual
weight. - Stack on mobile. - Clearly label discount terms and validity
where relevant. - Avoid false urgency or unsubstantiated discount
claims. - Keep CTA contrast high and text readable over imagery.

------------------------------------------------------------------------

## 8. Category tiles

**Visible:** A section titled "Shop by Category" uses a row of pale grey
rounded tiles. Each tile contains a product/category image, label, and
small chevron. A "View All" action appears at the right of the section
heading.

**Recommended specification:** - Desktop: 6--7 categories visible in one
row. - Tablet: 4--5 visible, with horizontal scrolling if necessary. -
Mobile: 2--3 visible with horizontal swipe and clear scroll
affordance. - Tile background: `#F5F7FA`. - Radius: approximately 10--14
px. - Image region: square or near-square; contain-fit product
photography. - Label: 12--14 px, semibold. - Entire tile should be
clickable, not just the text. - Use a clear focus outline for keyboard
users.

Use consistent category image scale, neutral backgrounds, and similar
visual lighting. Category images should not contain embedded text.

------------------------------------------------------------------------

## 9. Product cards and product display system

### 9.1 Card anatomy

**Visible:** The "Trending Now" row uses compact white cards with
product image, wishlist heart, product name, star rating and review
count, current price, and a dark add-to-cart button.

**Recommended hierarchy:** 1. Product image and optional promotional
badge. 2. Wishlist action. 3. Product name. 4. Rating and review count,
if genuine data exists. 5. Current price and optional original
price/discount. 6. Availability or delivery note where useful. 7.
Add-to-cart or choose-options action.

### 9.2 Card geometry

These are **recommended estimates**: - Card radius: 10--14 px. - Border:
1 px light neutral or very subtle shadow. - Internal padding: 10--14
px. - Image aspect ratio: 1:1 or 4:3 depending on product type. - Image
fit: `contain` for isolated electronics products. - Image background:
white or very light grey. - Product title: maximum 2 lines. - Rating:
compact, but not smaller than comfortably readable. - CTA height: 36--42
px desktop; at least 44 px touch target on mobile.

### 9.3 Product image treatment

-   Use consistent camera angle and scale across comparable products.
-   Prefer clean studio images with neutral backgrounds.
-   Use lifestyle images on product detail pages and campaign banners to
    show context.
-   Never stretch product imagery.
-   Provide alternate product images for details, ports, accessories,
    and real-world use.
-   Use a consistent image crop strategy across a category.
-   Use placeholders or skeletons while images load.

### 9.4 Product card states

**Recommended interaction states (inferred):** - Default: neutral
card. - Hover: subtle lift or border emphasis; optional secondary image
reveal. - Focus: visible keyboard outline. - Wishlist selected: filled
heart and accessible selected state. - Add-to-cart loading: brief
progress feedback. - Added: confirmation state and cart count update. -
Out of stock: clearly labelled; disable purchase action and offer
notification if supported.

Do not rely on colour alone to show selected or unavailable states.

### 9.5 Product detail page guidance

The screenshot does not show a product detail page. Recommended
design: - Desktop: image gallery on the left, purchase information on
the right. - Mobile: gallery first, then title, rating, price, variants,
delivery, and CTA. - Show key specifications in a scannable
list/table. - Include delivery estimate, return policy, warranty, and
payment reassurance near purchase controls. - Use sticky purchase
summary on desktop only if it does not obstruct content. - Include
reviews, questions, compatibility details, and related products where
relevant.

------------------------------------------------------------------------

## 10. Buttons, badges, icons, and form controls

### 10.1 Buttons

**Visible:** Hero CTAs are white pill-like buttons with dark text;
product CTAs are dark rectangular buttons with rounded corners; blue is
used for links and some promotional actions.

**Recommended button variants:**

  -----------------------------------------------------------------------
  Variant                 Appearance              Use
  ----------------------- ----------------------- -----------------------
  Primary                 Blue fill, white text   Main purchase/checkout
                                                  action

  Secondary               White/light fill, dark  Supporting action
                          text, border            

  Dark                    Near-black fill, white  High-contrast campaign
                          text                    or compact product CTA

  Text/link               Blue text, no fill      "View all", inline
                                                  navigation

  Disabled                Muted surface and text  Unavailable action
  -----------------------------------------------------------------------

**Recommended dimensions:** - Primary desktop height: 42--48 px. -
Mobile touch height: 44--52 px. - Horizontal padding: 16--22 px. -
Radius: 8--12 px for standard buttons; full pill only for selected
hero/promotional CTAs. - Use clear verbs: "Shop now", "Add to cart",
"Continue to checkout".

### 10.2 Badges

Use badges sparingly for: - New - Sale - Best seller - Limited stock -
Out of stock

Badge text must be truthful and understandable. Do not show a sale badge
unless a real comparison price exists.

### 10.3 Icons

-   Use one consistent icon family, preferably simple outline icons.
-   Maintain consistent stroke weight and optical size.
-   Standard icon sizes: 16 px for inline utility, 20--24 px for header
    actions, 24 px for feature/trust indicators.
-   Provide accessible labels for icon-only controls.
-   Do not use emoji as replacements for core interface icons.

### 10.4 Inputs

Search, newsletter, and checkout fields should have: - Persistent labels
or accessible names. - Clear focus border. - Helpful placeholder
examples, not placeholder-only labels. - Visible validation and error
messages. - Adequate height and spacing. - Clear success feedback after
submission.

------------------------------------------------------------------------

## 11. Trust strip, newsletter, and footer

### 11.1 Trust/service strip

**Visible:** Four evenly spaced benefits use blue outline icons, bold
short labels, and smaller descriptions: shipping, returns, support, and
secure payments.

**Recommendation:** - Use four columns on wide desktop. - Use two
columns on tablet and mobile, or a horizontally scrollable set if
necessary. - Keep descriptions concise. - Link each benefit to the
relevant policy or support page. - Only advertise services the store
actually provides.

### 11.2 Newsletter/community panel

**Visible:** A pale neutral rounded panel includes a paper-plane icon,
community headline, short copy, email field, and blue subscribe button.

**Recommendation:** - Explain what subscribers receive and how often. -
Include consent/privacy wording where legally required. - Provide inline
validation and a clear success state. - On mobile, stack text, field,
and button. - Avoid making newsletter signup block the shopping journey.

### 11.3 Footer

**Visible:** Dark footer with brand/logo and short description at left;
multiple link columns for Shop, Company, and Support; app download
badges at right; social icons; and a lower legal row.

**Recommended structure:** - Brand statement and social links. -
Shop/category links. - Company/about links. - Support/policies/order
tracking. - App links only if a real app exists. - Bottom row for
copyright, privacy, terms, and sitemap.

On mobile, use collapsible footer groups with clear headings. Keep legal
links accessible and do not hide essential support information.

------------------------------------------------------------------------

## 12. Backgrounds, gradients, shadows, and depth

### 12.1 Surface hierarchy

Use depth sparingly: - Main page: white. - Secondary sections: very
light cool grey. - Category tiles: pale grey. - Hero: deep navy/blue
gradient with photography. - Footer: near-black/navy. - Cards: white
with subtle border or soft shadow.

### 12.2 Shadows

**Estimate/recommendation:** The screenshot's cards appear mostly flat
with subtle separation; it does not show strong neumorphism or heavy
glassmorphism.

Recommended shadow levels: - Card default: very subtle shadow or 1 px
border. - Card hover: slightly stronger shadow and small elevation. -
Dropdown/drawer: medium shadow to separate from page. - Modal: stronger
shadow plus backdrop dimming.

Avoid heavy shadows on every card. Do not use glass effects as a default
surface.

### 12.3 Glass, blur, and glow

**Visible:** No clearly identifiable glassmorphism is required by the
reference. The hero uses atmospheric lighting and a dark photographic
background.

**Recommendation:** Avoid glassmorphism for core product cards. A subtle
translucent treatment may be used for a hero overlay or floating
carousel control only if it improves contrast. Use glow sparingly and
only for a specific campaign or tech feature.

------------------------------------------------------------------------

## 13. Animation and interaction specifications

The screenshot is static, so all behaviours in this section are
**recommendations/inferences**, not observed facts.

### 13.1 Motion principles

-   Motion should be short, purposeful, and consistent.
-   Prefer opacity and small transform transitions.
-   Avoid large layout shifts.
-   Respect the user's reduced-motion preference.
-   Never make essential information available only through animation or
    hover.
-   Avoid autoplaying distracting motion or flashing effects.

### 13.2 Recommended motion tokens

  Interaction              Recommended duration Easing / behaviour
  -------------------- ------------------------ ---------------------------
  Button hover/press                120--180 ms Ease-out
  Link colour change                120--160 ms Ease
  Product card hover                180--240 ms Ease-out, subtle lift
  Wishlist feedback                 160--220 ms Small scale/colour change
  Cart drawer                       220--300 ms Ease-out slide
  Dropdown/menu                     160--220 ms Fade + slight translate
  Scroll reveal                     300--500 ms Gentle fade/translate
  Toast notification     180 ms in / 150 ms out Fade/slide

### 13.3 Specific interactions

-   **Navigation:** Active item indicator changes; menus open on click
    and support keyboard use.
-   **Search:** Suggestions appear after a short input delay; arrow keys
    navigate; Enter selects.
-   **Hero carousel:** Manual controls always available; auto-rotation
    optional and pauseable.
-   **Category tiles:** Small lift or border emphasis on hover; no
    essential content hidden.
-   **Product cards:** Optional image swap on hover; quick-add only if
    product options are unambiguous.
-   **Wishlist:** Immediate selected feedback; announce state to
    assistive technology.
-   **Add to cart:** Button confirms success; cart badge updates;
    optional cart drawer opens.
-   **Cart drawer:** Close button, Escape key, backdrop click, focus
    management, and body scroll handling.
-   **Newsletter:** Validate email and show success/error feedback.
-   **Loading:** Skeletons should match final content geometry to
    minimise layout shift.

------------------------------------------------------------------------

## 14. Responsive design rules

The screenshot does not reveal actual responsive breakpoints. The
following are **recommended starting breakpoints**, to be validated
against real content.

  ------------------------------------------------------------------------
  Name                                Viewport width Recommended layout
  --------------------- ---------------------------- ---------------------
  Small mobile                           320--374 px Single-column
                                                     content, compact
                                                     header

  Mobile                                 375--767 px Stacked sections,
                                                     horizontal
                                                     category/product
                                                     rails

  Tablet                                768--1023 px 2-column promotions,
                                                     3--4 product columns

  Desktop                              1024--1279 px Full navigation, 4--5
                                                     product columns

  Wide desktop                     1280 px and above Max-width content,
                                                     full merchandising
                                                     grid
  ------------------------------------------------------------------------

### 14.1 Responsive behaviour

-   Use a fluid container with a maximum width.
-   Avoid fixed widths that cause horizontal overflow.
-   Hero text must remain readable and CTA visible at every width.
-   Product grids should reduce columns progressively.
-   Category and product carousels should support touch swipe and
    visible controls.
-   Use responsive image sources and appropriate image sizes.
-   Keep controls comfortably tappable.
-   Avoid hover-only affordances on touch devices.
-   Ensure header controls do not wrap unpredictably.

### 14.2 Mobile-specific header

Recommended mobile header: - Brand logo. - Menu button. - Search icon or
expandable search. - Cart icon with count. - Account access inside menu
or a compact icon if space allows.

Keep the announcement message short. Use a drawer for categories and
secondary navigation. Search and cart should remain easy to reach.

### 14.3 Mobile-specific shopping

-   Product cards: two columns where card width permits; one column for
    narrow layouts or large product formats.
-   Product image: consistent square/4:3 frame.
-   Add-to-cart: full-width or prominent within card.
-   Product details: sticky bottom purchase bar may be used, with
    safe-area padding.
-   Checkout: single-column form, clear step progress, and visible order
    summary.
-   Filters: open in a bottom sheet or side drawer with clear Apply and
    Reset actions.
-   Avoid tiny horizontal controls and dense multi-column forms.

------------------------------------------------------------------------

## 15. Image and asset guidelines

### 15.1 Image roles

1.  **Hero image:** High-impact campaign composition with product
    cluster and sufficient negative space for text.
2.  **Category image:** Single product or category-representative image
    with consistent lighting and crop.
3.  **Collection banner:** Lifestyle/product image with a clear
    text-safe area.
4.  **Product card:** Clean, consistent studio product photography.
5.  **Product detail gallery:** Multiple angles, close-ups,
    ports/accessories, and lifestyle context.
6.  **Trust icons:** Consistent vector icon family.

### 15.2 Image quality and composition

-   Use sharp, high-resolution source images.
-   Keep product edges and silhouettes clear.
-   Use a consistent light direction and visual treatment.
-   Do not mix low-quality cutouts with premium studio photography.
-   Keep text out of images where possible; render text as live
    interface content.
-   Ensure hero image crops work at desktop and mobile ratios.
-   Use descriptive alt text for meaningful product images; decorative
    images should have empty alt text where appropriate.
-   Optimise images to avoid slow page loading.

### 15.3 Asset consistency

Create an asset naming convention based on role and product identity.
Maintain a consistent set of image ratios and backgrounds. Use original
or properly licensed assets; do not reuse the screenshot's brand artwork
or product compositions.

------------------------------------------------------------------------

## 16. Component design specifications

The following component inventory is a design specification, not source
code.

  -----------------------------------------------------------------------
  Component               Required visual         Key states
                          structure               
  ----------------------- ----------------------- -----------------------
  Announcement bar        Dark strip, concise     Default, compact/mobile
                          message, utility        
                          controls                

  Site header             Logo, nav, search,      Default, sticky, mobile
                          account, cart           

  Navigation menu         Grouped links and       Closed, open, focused
                          optional feature panel  

  Search field            Search icon, input,     Empty, typing, results,
                          suggestions             no results

  Hero                    Eyebrow, headline,      Default, slide states
                          copy, CTA, image        

  Section heading         Title and optional      Default
                          "View all"              

  Category tile           Image, label, chevron   Default, hover, focus

  Collection card         Image, text overlay,    Default, hover, focus
                          CTA                     

  Promotion banner        Campaign copy, image,   Default, mobile stack
                          CTA                     

  Product card            Image, wishlist, title, Default, hover,
                          rating, price, CTA      loading, added,
                                                  unavailable

  Rating display          Stars, numeric/review   Rated, unrated
                          count if genuine        

  Price display           Current price, optional Regular, discounted
                          old price/discount      

  Trust item              Icon, title, short      Default
                          description             

  Newsletter form         Email input, subscribe  Empty, invalid,
                          action                  submitting, success

  Cart drawer             Items, quantity,        Open, empty, populated
                          subtotal, checkout CTA  

  Footer                  Brand block, link       Desktop, mobile
                          groups, social, legal   accordion

  Toast                   Short status message    Success, error,
                                                  informational

  Modal/dialog            Focused content and     Open, closed
                          actions                 
  -----------------------------------------------------------------------

### 16.1 Consistency requirements

-   Use the same radius family across related components.
-   Use one icon family.
-   Use consistent button heights and focus styles.
-   Keep card image frames consistent within a product category.
-   Keep section headings and "View all" alignment consistent.
-   Use the same spacing tokens across all pages.
-   Define empty, loading, error, disabled, and success states---not
    just the ideal populated state.

------------------------------------------------------------------------

## 17. Accessibility and usability

Accessibility is part of the design, not a final polish step.

### 17.1 Visual accessibility

-   Maintain WCAG 2.2 AA contrast for normal text and essential
    controls.
-   Do not use colour alone to convey stock, error, selection, or
    rating.
-   Use readable text sizes; avoid tiny metadata on mobile.
-   Keep visible focus indicators for keyboard users.
-   Do not place text over busy imagery without a contrast treatment.
-   Ensure controls have adequate touch target size (aim for at least 44
    × 44 CSS px).

### 17.2 Interaction accessibility

-   All navigation and controls must work with keyboard input.
-   Menus and drawers must expose their expanded/collapsed state.
-   Dialogs must manage focus and return focus when closed.
-   Forms must have labels, instructions, and clear error messages.
-   Carousel controls must be labelled and keyboard accessible.
-   Respect reduced-motion settings.
-   Provide accessible names for icon-only buttons.
-   Do not use hover as the only way to reveal content.

### 17.3 Shopping usability

-   Display total cost and shipping information before checkout
    completion.
-   Do not hide return or warranty information.
-   Keep product names, prices, variants, and availability unambiguous.
-   Make cart quantity changes and item removal easy to understand.
-   Show clear feedback after add-to-cart and checkout actions.
-   Avoid deceptive urgency, fake ratings, or misleading discount
    presentation.

------------------------------------------------------------------------

## 18. Frontend implementation recommendations

These recommendations help preserve the design system during
implementation. They are architectural guidance only; this document
intentionally contains no website code.

### 18.1 Design tokens first

Establish reusable tokens for: - Brand and semantic colours. -
Typography families, sizes, weights, and line heights. - Spacing
scale. - Content widths and grid gaps. - Border radii. - Border
colours. - Elevation/shadows. - Motion durations and easing. -
Breakpoints.

Do not scatter one-off values throughout individual page designs.

### 18.2 Component architecture

Organise the interface around reusable design components: - Global
shell: announcement bar, header, navigation, footer. - Merchandising:
hero, category tiles, collection cards, campaign banners. - Commerce:
product card, price, rating, wishlist, cart drawer. - Forms: search,
newsletter, checkout fields. - Feedback: toast, skeleton, empty state,
error state.

Keep visual presentation consistent across homepage, category pages,
search results, product details, cart, checkout, and account pages.

### 18.3 Responsive and performance considerations

-   Use responsive images and modern image formats where supported.
-   Reserve image dimensions to reduce layout shifts.
-   Lazy-load below-the-fold imagery.
-   Prioritise the hero asset without delaying the rest of the page.
-   Keep animation lightweight and avoid animating expensive layout
    properties.
-   Test touch, keyboard, and pointer interactions.
-   Avoid relying on hover-only styles.
-   Validate real device widths, not only browser presets.

### 18.4 Design QA

Compare the rendered implementation against this document at: - 375 px
mobile width. - 768 px tablet width. - 1024 px desktop width. - 1440 px
wide desktop width.

Check hierarchy, spacing, image crops, contrast, alignment, component
states, and shopping flow. These widths are QA checkpoints, not
mandatory CSS breakpoint values.

------------------------------------------------------------------------

## 19. Design quality checklist

### Brand and visual identity

-   [ ] New brand identity is original and does not copy Voltix assets.
-   [ ] Primary, secondary, and accent colours are used consistently.
-   [ ] Typography hierarchy is clear.
-   [ ] Photography has a consistent visual treatment.
-   [ ] Hero feels distinctive and communicates the store's offer.

### Layout and hierarchy

-   [ ] Header and content share consistent alignment.
-   [ ] Homepage sections follow a clear shopping journey.
-   [ ] Section titles and "View all" links are consistent.
-   [ ] Category and product grids adapt cleanly to screen size.
-   [ ] Page length is purposeful, not padded with unnecessary sections.

### Product experience

-   [ ] Product images use consistent frames.
-   [ ] Product titles and prices are easy to scan.
-   [ ] Ratings and review counts are genuine.
-   [ ] Wishlist and add-to-cart states are clear.
-   [ ] Out-of-stock and loading states are designed.
-   [ ] Product detail pages show specifications and purchase
    reassurance.

### Interaction

-   [ ] Buttons have default, hover, focus, pressed, loading, and
    disabled states as applicable.
-   [ ] Search suggestions are keyboard accessible.
-   [ ] Cart feedback is immediate and understandable.
-   [ ] Menus and drawers work with keyboard and touch.
-   [ ] Motion is subtle and reduced-motion aware.

### Responsive and accessibility

-   [ ] No horizontal overflow at 320 px and above.
-   [ ] Mobile controls are easy to tap.
-   [ ] Text and controls have sufficient contrast.
-   [ ] Focus indicators are visible.
-   [ ] Forms have labels and clear errors.
-   [ ] Images have appropriate alternative text.
-   [ ] Essential information is not hidden behind hover.

### Trust and content

-   [ ] Shipping, returns, support, and payment claims are accurate.
-   [ ] Promotions have clear terms.
-   [ ] Newsletter consent and privacy information are appropriate.
-   [ ] Footer links are useful and functional.
-   [ ] Empty, error, and success states are included.

------------------------------------------------------------------------

## 20. Implementation priorities

Prioritise the design work in this order:

### Priority 1 --- Establish the visual foundation

-   Finalise the new brand identity.
-   Confirm the palette and typography.
-   Define spacing, grid, radius, and shadow tokens.
-   Establish image style and asset rules.

### Priority 2 --- Build the essential shopping shell

-   Announcement bar.
-   Header and navigation.
-   Search entry point.
-   Responsive page container.
-   Footer.

### Priority 3 --- Design the key merchandising experience

-   Hero.
-   Category tiles.
-   Featured collections.
-   Campaign banners.
-   Product cards and product grids.

### Priority 4 --- Complete the commerce journey

-   Product details.
-   Wishlist.
-   Cart drawer/cart page.
-   Checkout.
-   Order confirmation.
-   Account and order history.

### Priority 5 --- Add polish and supporting states

-   Hover and focus states.
-   Loading skeletons.
-   Toasts and cart feedback.
-   Empty/error states.
-   Newsletter.
-   Trust strip and policy links.

### Priority 6 --- Validate quality

-   Desktop, tablet, and mobile QA.
-   Accessibility review.
-   Image and performance review.
-   Real content and product data review.
-   Final consistency pass across all pages.

------------------------------------------------------------------------

## 21. Final design decision summary

**Chosen direction:** Confident Modern Tech Marketplace.

**Reference characteristics to preserve:** - White shopping canvas with
dark navy hero and footer. - Blue technology accent. - Strong, readable
sans-serif headings. - Clear category tiles and image-led collection
cards. - Compact product cards with visible price and purchase action. -
Trust benefits and support information. - A clear progression from
discovery to purchase.

**Improvements recommended for the new store:** - Create an original
brand identity and hero campaign. - Make search and category navigation
more accessible. - Use consistent product photography and image
ratios. - Ensure product cards remain readable at mobile widths. - Add
complete interaction, loading, empty, and error states. - Make carousel
motion pauseable and reduced-motion aware. - Improve accessibility and
avoid hover-only interactions. - Keep promotions, ratings, delivery, and
trust claims truthful.

**Evidence limitations:** The uploaded reference is one static
screenshot. Exact font family, source colours, spacing tokens, component
dimensions, hover behaviour, animation, sticky-header behaviour, menu
interactions, mobile layouts, and backend functionality cannot be
confirmed from it. All such values and behaviours in this document are
explicitly estimates or recommendations and should be validated during
design and QA.

------------------------------------------------------------------------

**End of DESIGN.md**
