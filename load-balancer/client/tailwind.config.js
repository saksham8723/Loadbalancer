/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          500: '#6D5DF6',
          600: '#5a48f1',
          700: '#4a3bd4'
        }
      }
    }
  },
  plugins: []
};
