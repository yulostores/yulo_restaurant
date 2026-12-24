/** @type {import('tailwindcss').Config} */
// A redesign token as a Tailwind colour. Without an opacity modifier it is the plain variable,
// so it works in every browser; only `/opacity` classes use color-mix(), which needs
// Chrome 111 / Safari 16.2 — an older WebView just drops that one translucent fill.
const tok = (name) => ({ opacityValue }) =>
  opacityValue === undefined || opacityValue === "1" || opacityValue === 1 || String(opacityValue).startsWith("var(")
    ? `var(${name})`
    : `color-mix(in srgb, var(${name}) calc(${opacityValue} * 100%), transparent)`;

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Brand palette. Each value is a CSS variable (RGB channels) so the owner portal's
        // theme (src/styles/owner-theme.css) can repaint it — light and dark — while the
        // customer menu and the staff apps keep these original values from index.css.
        brand: {
          red: "rgb(var(--brand-red) / <alpha-value>)",
          orange: "rgb(var(--brand-orange) / <alpha-value>)",
          maroon: "rgb(var(--brand-maroon) / <alpha-value>)",
          cream: "rgb(var(--brand-cream) / <alpha-value>)",
          cream2: "rgb(var(--brand-cream2) / <alpha-value>)",
          dark: "rgb(var(--brand-dark) / <alpha-value>)",
          dark2: "rgb(var(--brand-dark2) / <alpha-value>)",
          page: "rgb(var(--brand-page) / <alpha-value>)",
          saffron: "rgb(var(--brand-saffron) / <alpha-value>)",
          green: "rgb(var(--brand-green) / <alpha-value>)",
        },
        // The restaurant-portal redesign's tokens (Downloads/restaurant_redesign.html), named
        // as there. Defined in src/styles/owner-theme.css, with dark values.
        // Plain var() unless an opacity modifier is used (bg-ds-n0/90) — see tok().
        ds: {
          bg: tok("--surface-app-bg"),
          card: tok("--surface-card"),
          border: tok("--border-default"),
          "border-card": tok("--border-card"),
          text: tok("--text-primary"),
          text2: tok("--text-secondary"),
          text3: tok("--text-tertiary"),
          p50: tok("--primary-50"),
          p100: tok("--primary-100"),
          p200: tok("--primary-200"),
          p300: tok("--primary-300"),
          p400: tok("--primary-400"),
          p500: tok("--primary-500"),
          p700: tok("--primary-700"),
          p900: tok("--primary-900"),
          s100: tok("--success-100"),
          s500: tok("--success-500"),
          s700: tok("--success-700"),
          w100: tok("--warning-100"),
          w500: tok("--warning-500"),
          w700: tok("--warning-700"),
          e100: tok("--error-100"),
          e500: tok("--error-500"),
          e700: tok("--error-700"),
          i100: tok("--info-100"),
          i500: tok("--info-500"),
          i700: tok("--info-700"),
          n0: tok("--neutral-0"),
          n25: tok("--neutral-25"),
          n50: tok("--neutral-50"),
          n75: tok("--neutral-75"),
          n100: tok("--neutral-100"),
          n200: tok("--neutral-200"),
          n500: tok("--neutral-500"),
          n600: tok("--neutral-600"),
          n900: tok("--neutral-900"),
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      backgroundImage: {
        // Variables so the owner theme can make them the redesign's solid orange.
        "brand-gradient": "var(--brand-gradient)",
        "brand-gradient-v": "var(--brand-gradient-v)",
        "sidebar-gradient": "var(--sidebar-gradient)",
      },
      boxShadow: {
        // Redesign elevations (owner-theme.css).
        e1: "var(--elevation-1)",
        "e2-primary": "var(--elevation-2-primary)",
        e3: "var(--elevation-3)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "scan-line": {
          "0%": { top: "0%" },
          "50%": { top: "100%" },
          "100%": { top: "0%" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "scan-line": "scan-line 2s ease-in-out infinite",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    // `owner:` — styles that apply only inside the owner portal's redesigned theme
    // (<html class="owner-ui">, set by src/lib/ownerTheme.js), so shared components keep
    // their old look in the customer menu and the staff apps.
    function ({ addVariant }) {
      addVariant("owner", ".owner-ui &");
      addVariant("owner-dark", '.owner-ui[data-theme="dark"] &');
    },
  ],
};
