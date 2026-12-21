import tailwind from "@tailwindcss/vite";
export default {
  base: "./",
  plugins: [tailwind()],
  esbuild: { jsx: "automatic" },
};
