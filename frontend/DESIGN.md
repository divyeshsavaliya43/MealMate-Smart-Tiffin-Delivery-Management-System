---
name: Culinary Harmony
colors:
  surface: '#f8f9ff'
  surface-dim: '#d0dbed'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e6eeff'
  surface-container-high: '#dee9fc'
  surface-container-highest: '#d9e3f6'
  on-surface: '#121c2a'
  on-surface-variant: '#584237'
  inverse-surface: '#27313f'
  inverse-on-surface: '#eaf1ff'
  outline: '#8c7164'
  outline-variant: '#e0c0b1'
  surface-tint: '#9d4300'
  primary: '#9d4300'
  on-primary: '#ffffff'
  primary-container: '#f97316'
  on-primary-container: '#582200'
  inverse-primary: '#ffb690'
  secondary: '#006e2d'
  on-secondary: '#ffffff'
  secondary-container: '#7cf994'
  on-secondary-container: '#007230'
  tertiary: '#735c00'
  on-tertiary: '#ffffff'
  tertiary-container: '#cea700'
  on-tertiary-container: '#4e3e00'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdbca'
  primary-fixed-dim: '#ffb690'
  on-primary-fixed: '#341100'
  on-primary-fixed-variant: '#783200'
  secondary-fixed: '#7ffc97'
  secondary-fixed-dim: '#62df7d'
  on-secondary-fixed: '#002109'
  on-secondary-fixed-variant: '#005320'
  tertiary-fixed: '#ffe083'
  tertiary-fixed-dim: '#eec200'
  on-tertiary-fixed: '#231b00'
  on-tertiary-fixed-variant: '#574500'
  background: '#f8f9ff'
  on-background: '#121c2a'
  surface-variant: '#d9e3f6'
typography:
  headline-xl:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: '800'
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '800'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.05em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  container-max: 1280px
  gutter: 24px
  margin-mobile: 16px
  margin-desktop: 48px
---

## Brand & Style
The design system is centered on the concept of "Nourishing Moments." It targets busy professionals and families who seek the comfort of a home-cooked meal without the labor. The aesthetic blends the efficiency of a high-end SaaS platform with the warmth of a premium lifestyle brand.

The style is a fusion of **Modern Corporate** and **Minimalism**, utilizing generous whitespace to allow food photography to serve as the primary visual driver. The UI evokes an emotional response of reliability, freshness, and culinary delight. Every interaction is designed to feel effortless, utilizing soft transitions and a rhythmic layout that mirrors the organized nature of a tiffin service.

## Colors
This design system utilizes a warm-toned palette designed to stimulate appetite and convey freshness.

- **Primary (Vibrant Orange):** Used for primary calls to action, price points, and active states. It represents heat, energy, and the "hero" of the meal.
- **Secondary (Fresh Green):** Reserved for health indicators (veg/non-veg), organic certifications, and success states. 
- **Accent (Sunny Yellow):** Used sparingly for highlighting special offers, ratings, and "chef's specials."
- **Neutral (Deep Charcoal):** Applied to all primary text to ensure high legibility against the cream background.
- **Background (Cream):** A warm off-white that prevents the interface from feeling "clinical," providing a cozy, kitchen-like atmosphere.

## Typography
The design system relies on **Inter** for its systematic clarity and modern profile. The hierarchy is heavily weighted toward bold, expressive headlines to create a premium editorial feel.

- **Headlines:** Use tight letter-spacing and heavy weights (700-800) to create a strong visual anchor.
- **Body Text:** Maintains generous line heights (1.5x) to ensure readability during quick browsing.
- **Labels:** Used for metadata like "Prep Time" or "Calorie Count," utilizing a slightly heavier weight and increased tracking for distinctiveness.

## Layout & Spacing
The layout follows a **fluid grid** logic with a strict 8px rhythmic increment.

- **Grid System:** A 12-column grid for desktop, 6-column for tablet, and 2-column for mobile.
- **Margins:** Desktop utilizes wide 48px margins to enforce the minimalist, airy aesthetic.
- **Padding:** Internal card padding should be a minimum of 24px (3x base) to ensure content doesn't feel cramped. 
- **Reflow:** On mobile, complex meal-plan tables reflow into vertical card stacks to maintain touch-friendly targets.

## Elevation & Depth
This design system uses **Ambient Shadows** to create a sense of tactile layering. Depth is used to distinguish between the background "canvas" and interactive "vessels."

- **Level 1 (Default Cards):** A very soft, diffused shadow (0px 4px 20px rgba(31, 41, 55, 0.05)) to lift food items from the cream background.
- **Level 2 (Hover/Active):** An increased spread and slightly higher opacity shadow (0px 10px 30px rgba(31, 41, 55, 0.1)) to simulate the element moving toward the user.
- **Level 3 (Modals/Overlays):** Deep, multi-layered shadows with a 10% black tint to focus the user’s attention on critical actions.

## Shapes
The shape language is defined by **Soft Geometric** forms. 

- **Cards & Containers:** Use a 16px (rounded-lg) radius to evoke friendliness and safety.
- **Buttons:** Use a 12px radius to appear substantial and "clickable."
- **Small Elements:** Tooltips and tags use an 8px radius.
- **Media:** Food photography should always follow the container's 16px radius to maintain a unified silhouette.

## Components
- **Buttons:** Primary buttons feature a subtle vertical gradient from `#F97316` to `#EA580C`. They use a slight scale-down effect (0.98) on click for tactile feedback.
- **Cards:** Food cards are the "hero" component. They include a top-aligned image with a bottom-protected text area. Transitions between states (hover) must be a smooth 200ms ease-in-out.
- **Input Fields:** Soft `#E5E7EB` borders that transition to a 2px `#F97316` border on focus. Icons are placed on the leading edge to aid quick recognition (e.g., a clock icon for delivery time).
- **Chips/Tags:** Used for dietary labels (e.g., "Keto", "High Protein"). These use low-saturation versions of the secondary or primary colors with high-contrast text.
- **Lists:** Order history and meal selections use thin, light dividers with generous vertical padding (16px) to maintain the airy feel.
- **Progress Indicators:** A custom stepper for delivery tracking that uses the Primary Orange for completed steps and a pulse animation for the active step.
