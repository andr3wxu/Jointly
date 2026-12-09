export const colors = {
  ink: '#312b3b', muted: '#8d8498', subtle: '#a69dac', purple: '#6959b5', purpleDark: '#514294',
  canvas: '#f8f6fb', panel: '#ffffff', line: '#ebe6ef', lilac: '#f1ecf8', green: '#e7f2ed',
  blue: '#e8eef8', gold: '#f6ecd3', danger: '#af6572', dangerBg: '#fbeef0', success: '#438675', successBg: '#e8f4ef',
};

// Matches GROUP_COLORS in shared/model.js and the .color-* classes in src/styles.css.
export const groupColors = {
  lilac: { label: 'Lilac', gradient: ['#6d5a97', '#a292bb'], soft: '#f0eaf9', ink: '#8a72ad', line: '#e1d9ef' },
  sage: { label: 'Sage', gradient: ['#3f7068', '#96b4a6'], soft: '#e8f2ee', ink: '#5e8f80', line: '#d9e9df' },
  ocean: { label: 'Ocean', gradient: ['#455e8c', '#9aa8c7'], soft: '#e8eef7', ink: '#6b84ae', line: '#d9e1f0' },
  coral: { label: 'Coral', gradient: ['#a65a4f', '#d69a86'], soft: '#fbece7', ink: '#b06e60', line: '#f1dcd4' },
  amber: { label: 'Amber', gradient: ['#8f6a2a', '#c9a764'], soft: '#f7f0de', ink: '#94732f', line: '#ecdfc0' },
  rose: { label: 'Rose', gradient: ['#96506e', '#c98ea8'], soft: '#f8e9f0', ink: '#a56582', line: '#eed6e1' },
  teal: { label: 'Teal', gradient: ['#2f6f78', '#7fb0b4'], soft: '#e4f2f3', ink: '#4b8a91', line: '#cfe5e7' },
  slate: { label: 'Slate', gradient: ['#4a4f5e', '#8f95a6'], soft: '#eceef2', ink: '#6b7184', line: '#dcdfe6' },
} as const;
export type GroupColor = keyof typeof groupColors;
export const GROUP_COLOR_IDS = Object.keys(groupColors) as GroupColor[];
export const paletteFor = (color?: string) => groupColors[(color && color in groupColors ? color : 'lilac') as GroupColor];

export const shadow = {
  shadowColor: '#39284f', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 2,
};
