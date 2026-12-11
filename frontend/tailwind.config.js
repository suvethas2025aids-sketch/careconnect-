/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#14283f',
        muted: '#718198',
        canvas: '#f5f8fc',
        teal: '#0eaa9b',
        'teal-dark': '#07877c',
        'blue-soft': '#eaf2ff'
      },
      boxShadow: {
        card: '0 12px 32px rgba(23, 55, 88, 0.06)'
      }
    }
  },
  plugins: []
};
