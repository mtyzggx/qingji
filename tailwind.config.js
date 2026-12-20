/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Helvetica Neue"',
          'sans-serif',
        ],
      },
      colors: {
        ios: {
          bg: '#F2F2F7',
          card: '#FFFFFF',
          darkBg: '#000000',
          darkCard: '#1C1C1E',
          darkElevated: '#2C2C2E',
          blue: '#007AFF',
          green: '#34C759',
          amber: '#FF9F0A',
          red: '#FF3B30',
          coral: '#FF5A5F',
          label: '#1C1C1E',
          secondary: '#8E8E93',
          tertiary: '#AEAEB2',
        },
      },
      boxShadow: {
        card: '0 2px 10px rgba(0, 0, 0, 0.03)',
        cardHover: '0 4px 16px rgba(0, 0, 0, 0.05)',
        sheet: '0 -8px 36px rgba(0, 0, 0, 0.12)',
        fab: '0 6px 18px rgba(0, 122, 255, 0.34)',
      },
      borderRadius: {
        card: '20px',
        group: '18px',
      },
    },
  },
  plugins: [],
};
