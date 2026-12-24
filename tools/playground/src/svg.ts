// Gives the React Native SDK the real react-native-svg, which it loads with require() as an app would.
// Imported before anything that looks for it.
import * as svg from 'react-native-svg';

(globalThis as unknown as { require: (name: string) => unknown }).require = (name) => {
  if (name === 'react-native-svg') return svg;
  throw new Error(`Not in the playground: ${name}`);
};
