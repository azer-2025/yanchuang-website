/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/prototype/SeaFooter.tsx', './src/prototype/BenefitsSection.tsx', './src/prototype/DirectionFeatures.tsx'],
  important: ':is(#site-footer, #key-benefits, #about, #directions.direction-features)',
  corePlugins: {preflight: false},
  theme: {
    extend: {
      fontFamily: {
        sans: 'var(--site-font-body)',
        heading: 'var(--site-font-heading)',
      },
      colors: {cream: '#EFF4FF', neon: '#6FFF00'},
    },
  },
  plugins: [],
};
