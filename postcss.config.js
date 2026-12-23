// Without this file Vite never runs Tailwind, and Medusa UI renders unstyled.
export default {
  plugins: { tailwindcss: {} },
}
