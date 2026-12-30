// Editor palette values for completed presets 16-20, copied from the sources each block names (attribution:
// package README, source notice section). Presets map these values onto tokens; they are not used elsewhere.

// Source: nordtheme/nord develop@005e87ea src/nord.scss (MIT)
export const FROST = {
  n0: '#2e3440', n1: '#3b4252', n2: '#434c5e', n3: '#4c566a', n4: '#d8dee9', n5: '#e5e9f0', n6: '#eceff4',
  n7: '#8fbcbb', n8: '#88c0d0', n9: '#81a1c1', n10: '#5e81ac', n11: '#bf616a', n12: '#d08770', n13: '#ebcb8b',
  n14: '#a3be8c', n15: '#b48ead',
} as const;

// Source: @catppuccin/palette@1.8.0 esm/palette.js (MIT), the colors the presets use.
export const PASTEL = {
  light: { base: '#eff1f5', mantle: '#e6e9ef', crust: '#dce0e8', surface0: '#ccd0da', surface1: '#bcc0cc', overlay0: '#9ca0b0', subtext0: '#6c6f85', text: '#4c4f69', mauve: '#8839ef', red: '#d20f39', peach: '#fe640b', yellow: '#df8e1d', green: '#40a02b', blue: '#1e66f5', sapphire: '#209fb5' },
  dim: { base: '#303446', mantle: '#292c3c', crust: '#232634', surface0: '#414559', surface1: '#51576d', overlay0: '#737994', subtext0: '#a5adce', text: '#c6d0f5', mauve: '#ca9ee6', red: '#e78284', peach: '#ef9f76', yellow: '#e5c890', green: '#a6d189', blue: '#8caaee', sapphire: '#85c1dc' },
  dark: { base: '#24273a', mantle: '#1e2030', crust: '#181926', surface0: '#363a4f', surface1: '#494d64', overlay0: '#6e738d', subtext0: '#a5adcb', text: '#cad3f5', mauve: '#c6a0f6', red: '#ed8796', peach: '#f5a97f', yellow: '#eed49f', green: '#a6da95', blue: '#8aadf4', sapphire: '#7dc4e4' },
  black: { base: '#1e1e2e', mantle: '#181825', crust: '#11111b', surface0: '#313244', surface1: '#45475a', overlay0: '#6c7086', subtext0: '#a6adc8', text: '#cdd6f4', mauve: '#cba6f7', red: '#f38ba8', peach: '#fab387', yellow: '#f9e2af', green: '#a6e3a1', blue: '#89b4fa', sapphire: '#74c7ec' },
} as const;

// Source: dracula-theme@v1.2.5 README.md (MIT)
export const NOCTURNE = {
  background: '#282a36', currentLine: '#44475a', foreground: '#f8f8f2', comment: '#6272a4', cyan: '#8be9fd',
  green: '#50fa7b', orange: '#ffb86c', pink: '#ff79c6', purple: '#bd93f9', red: '#ff5555', yellow: '#f1fa8c',
} as const;

// Source: solarized@v1.0.0beta1 README.md (MIT)
export const SYMMETRIC = {
  base03: '#002b36', base02: '#073642', base01: '#586e75', base00: '#657b83', base0: '#839496', base1: '#93a1a1',
  base2: '#eee8d5', base3: '#fdf6e3', yellow: '#b58900', orange: '#cb4b16', red: '#d30102', magenta: '#d33682',
  violet: '#6c71c4', blue: '#268bd2', cyan: '#2aa198', green: '#859900',
} as const;

// Source: gruvbox-community@v3.6.1 colors/gruvbox.vim (MIT)
export const RETRO = {
  dark0Hard: '#1d2021', dark0: '#282828', dark0Soft: '#32302f', dark1: '#3c3836', dark2: '#504945', dark3: '#665c54',
  dark4: '#7c6f64', gray: '#928374', light0Hard: '#f9f5d7', light0: '#fbf1c7', light0Soft: '#f2e5bc', light1: '#ebdbb2',
  light2: '#d5c4a1', light3: '#bdae93', light4: '#a89984', brightRed: '#fb4934', brightGreen: '#b8bb26',
  brightYellow: '#fabd2f', brightBlue: '#83a598', brightPurple: '#d3869b', brightAqua: '#8ec07c',
  brightOrange: '#fe8019', fadedRed: '#9d0006', fadedGreen: '#79740e', fadedYellow: '#b57614', fadedBlue: '#076678',
  fadedPurple: '#8f3f71', fadedAqua: '#427b58', fadedOrange: '#af3a03',
} as const;
