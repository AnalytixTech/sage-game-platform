/**
 * Layers views the way React Native does on a phone. react-native-web gives every View a layer of
 * its own (z-index: 0), so a board's z-indexes stay inside the board. On a phone a View has one only
 * when its style or props ask for it (formsStackingContext in React Native's ViewShadowNode.cpp);
 * without one, its children's z-indexes compete with whatever is around it, and a board can cover a
 * popup. Import this before react-native-web, which writes its styles as it loads.
 */
const insert = CSSStyleSheet.prototype.insertRule;

/** The rule as a phone would have it. */
export function phoneRule(rule: string): string {
  if (/^\.css-/.test(rule)) return rule.replace(/z-index:\s*0(?=[;}])/, 'z-index:auto');
  // A clipped view, or one that ignores touches, does get a layer.
  if (/^\.r-(overflow|pointerEvents)-/.test(rule) && /overflow-x:\s*hidden|pointer-events:\s*none/.test(rule)) return rule.replace(/\{/, '{isolation:isolate;');
  return rule;
}

CSSStyleSheet.prototype.insertRule = function (rule: string, index?: number) {
  return insert.call(this, phoneRule(rule), index);
};
