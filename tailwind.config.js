module.exports = {
  // Everly is light only. Medusa UI otherwise follows the OS into dark mode.
  darkMode: "class",
  presets: [require("@medusajs/ui-preset")],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}", "./node_modules/@medusajs/ui/dist/**/*.{js,jsx,ts,tsx}"],
}
