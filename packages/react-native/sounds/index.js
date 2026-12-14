'use strict';
/**
 * The SageGames sound pack: one short WAV per moment, made by tools/sounds/make-sounds.py.
 * Optional: only apps that import '@sagegames/react-native/sounds' bundle these files.
 *
 *   import { createAudioPlayer } from 'expo-audio';
 *   import { soundPackFeedback } from '@sagegames/react-native';
 *   import { SAGE_SOUND_PACK } from '@sagegames/react-native/sounds';
 *   <SageGameProvider feedback={soundPackFeedback({ sounds: SAGE_SOUND_PACK, createPlayer: createAudioPlayer })} … />
 */
exports.SAGE_SOUND_PACK = {
  tap: require('./tap.wav'),
  success: require('./success.wav'),
  warning: require('./warning.wav'),
  error: require('./error.wav'),
  celebrate: require('./celebrate.wav'),
  sow: require('./sow.wav'),
  move: require('./move.wav'),
  capture: require('./capture.wav'),
  crown: require('./crown.wav'),
  card: require('./card.wav'),
  deal: require('./deal.wav'),
};
