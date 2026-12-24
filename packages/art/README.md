# @sagegames/art

Rich graphics for [SageGames](https://sagegames.sageanalytix.cloud): carved boards, turned pieces and real cards, on the web and in React Native. All 57 games have a design of their own.

```bash
npm install @sagegames/art
npx expo install react-native-svg   # React Native only
```

```tsx
import { richArt } from '@sagegames/art';

<SageGameProvider graphics={{ level: 'rich', art: richArt, accent: '#1d8f6d', boards: 'ebony' }} …/>
```

It works with `@sagegames/react` and `@sagegames/react-native` of the same version. Every colour, shade, finish and part of each design can be changed: the [design guide](https://github.com/AnalytixTech/sage-game-platform/blob/main/docs/DESIGN_GUIDE.md#11-rich-graphics) explains how, and the [graphics reference](https://github.com/AnalytixTech/sage-game-platform/blob/main/docs/GRAPHICS_REFERENCE.md) lists the names in each game.
