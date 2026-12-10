/**
 * CallPilot mobile UI kit colours. Text is always black or white; colour
 * means the same thing everywhere:
 * - AI Blue: main actions, links, active tab, positive progress
 * - Mint: done/received, Call and Answer, Connected
 * - Amber: waiting / needs action
 * - Red: missed, unsuccessful, missing, End call, errors
 */
export const colors = {
  black: '#0B0F19',
  white: '#FFFFFF',

  aiBlue: '#1463FF',
  aiBlueText: '#1463FF',
  aiBlueTint: '#E8F0FD',
  mint: '#2EC4A0',
  /** Mint for icons/arrows on white (spec #0E9F6E). */
  mintText: '#0E9F6E',
  mintTint: '#E3F6EE',
  amber: '#F07A1A',
  amberText: '#F07A1A',
  amberTint: '#FDF1DC',
  red: '#E03131',
  redText: '#E03131',
  redTint: '#FBE5E5',
  lightGrey: '#F5F6F8',
  line: '#E6E8EC',
  callDark: '#1A1D23',

  /* ---- semantic aliases used across the app ---- */
  /** Main action colour (buttons, links, active tab). */
  primary: '#1463FF',
  /** Full-screen dark surface (call screens, black splash). */
  primaryDark: '#0B0F19',
  secondary: '#1463FF',
  primaryTint: '#E8F0FD',

  background: '#FFFFFF',
  surface: '#FFFFFF',

  textPrimary: '#0B0F19',
  /** The kit keeps text black; secondary lines differ by size/weight. */
  textSecondary: '#0B0F19',
  /** Placeholders and disabled hints only. */
  textMuted: '#6B7280',

  border: '#E6E8EC',
  divider: '#E6E8EC',
  cardBorder: '#E6E8EC',
  segmentTrack: '#F5F6F8',

  headerBackground: '#FFFFFF',
  headerText: '#0B0F19',
  headerTextSecondary: '#0B0F19',
  headerControl: '#F5F6F8',

  blueLight: '#E8F0FD',

  success: '#2EC4A0',
  warning: '#F07A1A',
  error: '#E03131',

  disabled: '#C9CDD4',

  // Call screens (black)
  darkControl: '#1A1D23',
  darkControlActive: '#FFFFFF',
  inputDark: '#F5F6F8',
  borderDark: '#E6E8EC',
} as const;

export type AppColor = keyof typeof colors;
