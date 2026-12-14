import { definePlugin } from '@sagegames/react-headless';
import { quizMasterRules } from '@sagegames/game-quiz-master';
import { QuizView } from '../games/QuizView';

/** quizMaster on its own, for apps that load each game when a player opens it (see lazyGames). */
export const quizMaster = definePlugin({
  rules: quizMasterRules,
  title: 'Quiz Master',
  instructions: 'Answer each question before the timer runs out. Faster answers and streaks score more.',
  View: QuizView,
});

export default quizMaster;
