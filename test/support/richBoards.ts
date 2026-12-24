/** Draws the rich boards in busy positions, for the tests of both SDKs' art. */
import { createElement as h, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ayoRules, AyoState } from '@sagegames/game-ayo';
import { draughtsRules, DraughtsState } from '@sagegames/game-draughts';
import { whotRules, WhotState } from '@sagegames/game-whot';
import { ArtPack, defaultLabels, GraphicsConfig, lookTheme, presets, resolveLook, useAyo, useDraughts, useWhot } from '@sagegames/react-headless';
import { statesDuringPlay } from './autoplay';
import { PART_SCENES, VIEW_COLORS } from './partScenes';

const motion = { reduced: false, celebrations: true, ms: () => 100, spring: { friction: 10, tension: 100 } } as never;
const still = { busy: false, by: null, slide: null, doomed: new Set<number>(), key: 0 };
const nothing = () => undefined;

const ayo = statesDuringPlay(ayoRules, 'art', {}, 8).at(-1) as AyoState;
const draughts = statesDuringPlay(draughtsRules, 'art', {}, 2).at(-1) as DraughtsState;
const dealt = statesDuringPlay(whotRules, 'art', {}, 0)[0] as WhotState;
const whot: WhotState = { ...dealt, hands: [dealt.hands[0], dealt.hands[1].slice(0, 1)] };

type Common = Record<string, unknown>;
/** A board with something of everything on it: rings, seeds in both stores, kings, taken pieces, a player on their last card. */
const SCENES: Record<string, (props: Common & { Board: never }) => ReactElement> = {
  game_ayo_001: function Ayo({ Board, ...common }) {
    const state: AyoState = { ...ayo, turn: 0, over: false, stores: [7, 13] } as AyoState;
    return h(Board, { ...common, state, model: useAyo(state, nothing, {}), playback: { ...still, state, doomed: new Set([9]) } } as never);
  },
  game_draughts_001: function Draughts({ Board, ...common }) {
    const board = draughts.board.slice();
    board[board.findIndex((p) => p === 1)] = 2;
    board[board.findIndex((p) => p === -1)] = -2;
    const state = { ...draughts, board, captured: [3, 2] } as DraughtsState;
    return h(Board, { ...common, state, model: useDraughts(state, nothing, {}), playback: { ...still, state } } as never);
  },
  game_whot_001: function Whot({ Board, ...common }) {
    const model = useWhot(whot, nothing, {});
    return h(Board, { ...common, state: whot, model, playback: { ...still, state: whot }, marketLabel: 'Go to market' } as never);
  },
};

/** The markup of a game's ground and board under a graphics setting. */
export function drawRich(pack: ArtPack, gameId: string, config: GraphicsConfig = {}, room: Common = {}): string {
  const art = pack.games[gameId];
  const look = resolveLook(art, { ...config, art: pack });
  const common = { look, animation: 'full', motion, theme: lookTheme(presets.arcade, look), labels: defaultLabels, width: 358, height: 700, wide: false, disabled: false, ...room };
  const { text, primary } = common.theme.colors;
  const board = art.Board
    ? [h(SCENES[gameId] as never, { key: 'board', ...common, Board: art.Board } as never)]
    : PART_SCENES[art.key].map(([name, w, tall, o = {}], i) => h(art.Part as never, { key: i, look, name, w, h: tall, o, behind: false } as never));
  return renderToStaticMarkup(h('div', { style: { color: text, borderColor: primary }, title: (VIEW_COLORS[art.key] ?? []).map((name) => Object.values(look.colors[name as never]).join()).join() || undefined }, h(art.Ground as never, { look } as never), ...board));
}
