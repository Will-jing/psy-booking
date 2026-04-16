import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        primary: "#FF8C69",
        "primary-light": "#FFB399",
        secondary: "#6B9EC2",
        accent: "#F5E6D3",
        background: "#FFF9F5"
      }
    }
  },
  plugins: []
};

export default config;
