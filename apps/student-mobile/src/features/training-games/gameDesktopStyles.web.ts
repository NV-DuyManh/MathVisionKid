// Fine-pointer web presentation. Gameplay, assets and native UI stay in the package.
export const GAME_DESKTOP_STYLES = `
@media (pointer:fine) {
  [data-game] { container:training-game / inline-size; }
  [data-game] :is(button,[role="button"],input):focus-visible { outline:3px solid #7955ec; outline-offset:3px; }
  [data-game="race-to-finish"] [data-testid="game-camera"] {
    max-width:100%; max-height:100%;
    background:radial-gradient(ellipse at 50% 0,#a9754338,transparent 70%),repeating-linear-gradient(0deg,#f2d1a408 0 1px,transparent 1px 6px),linear-gradient(110deg,#392a24,#231d23 50%,#392a24);
  }
  [data-game="race-to-finish"] [data-testid="race-board"] { border-radius:12px; box-shadow:0 8px 28px #0f0b12aa,0 0 0 1px #e9b97355; }
  [data-game="race-to-finish"] [data-testid="race-hud-top"] { padding:12px 16px; align-items:center; }
  [data-game="race-to-finish"] [data-testid="race-player-roster"] { position:absolute; left:50%; transform:translateX(-50%); gap:8px; }
  [data-game="race-to-finish"] [data-testid="race-hud-bottom"] { left:16px; right:16px; bottom:12px; }
  [data-game="race-to-finish"] [data-testid="roll-dice-button"] { min-width:160px; min-height:60px; }
  [data-game="race-to-finish"] [data-testid="roll-dice-button"] > div { font-size:24px; }
  [data-game="terrain-racing"], [data-game="terrain-racing"] [data-testid^="supercar-state-"] { background:radial-gradient(ellipse at 50% 25%,#c58c5738,transparent 65%),linear-gradient(110deg,#29272d,#443b32 60%,#25242b); }
  [data-game="terrain-racing"] [data-testid="supercar-hud"] { background:#302a29; }
  [data-game="terrain-racing"] [data-testid="supercar-workspace"] { display:flex; flex-direction:column; gap:12px; padding:0 14px; background:transparent; overflow:auto; }
  [data-game="terrain-racing"] [data-testid="supercar-road"] { min-height:340px; border-radius:15px; border:1px solid #a282594f; }
  [data-game="terrain-racing"] [data-testid="supercar-control"] { min-width:0; min-height:380px; flex:1; }
  [data-game="terrain-racing"] [data-testid="supercar-control"] > div { min-height:100%; }
  [data-game="terrain-racing"] [data-testid="supercar-question"] { width:100%; max-width:none; flex:1; padding:20px; gap:12px; display:grid; grid-template-rows:auto auto auto minmax(120px,1fr) auto; }
  [data-game="terrain-racing"] [data-testid="supercar-question"] > :first-child { font-size:18px; line-height:25px; }
  [data-game="terrain-racing"] [data-testid="supercar-question"] > :nth-child(2) > div { min-height:80px; justify-content:center; gap:8px; }
  [data-game="terrain-racing"] [data-testid="supercar-question"] > :nth-child(4) { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:1fr; gap:12px; }
  [data-game="terrain-racing"] [data-testid^="supercar-answer-"] { width:100%; min-height:64px; padding:12px; }
  [data-game="terrain-racing"] [data-testid^="supercar-answer-"] > div { font-size:26px; }
  [data-game="terrain-racing"] :is([data-testid="supercar-victory"],[data-testid="supercar-loss"]) { flex:1; max-width:none; justify-content:center; padding:22px; }
  /* The full-height field already paints this backdrop once behind the centered world. */
  [data-game="energy-defense"] [data-testid="energy-painted-stage"] > div:first-child > div:first-child { display:none; }
}
@media (pointer:fine) {
 @container training-game (min-width:760px) {
  [data-game="terrain-racing"] [data-testid="supercar-workspace"] { display:grid; grid-template-columns:minmax(0,1fr) 320px; grid-template-rows:minmax(0,1fr); overflow:hidden; }
  [data-game="terrain-racing"] :is([data-testid="supercar-road"],[data-testid="supercar-control"]) { min-height:0; height:100%; }
  [data-game="energy-defense"] [data-testid="energy-page"] > div, [data-game="energy-defense"] [data-testid="energy-content"] { flex:1!important; min-height:0; }
  [data-game="energy-defense"] [data-testid="energy-content"] { width:100%; max-width:none; padding:12px; }
  [data-game="energy-defense"] [data-testid="energy-layout"] { display:grid; grid-template-columns:minmax(0,1fr) 340px; grid-template-rows:minmax(0,1fr); align-items:stretch!important; gap:12px!important; flex:1; min-height:0; }
  [data-game="energy-defense"] [data-testid="energy-map-column"], [data-game="energy-defense"] [data-testid="energy-map-column"] > div { display:flex; flex:1!important; min-height:0; }
  [data-game="energy-defense"] [data-testid="energy-battlefield"] { width:100%; flex:1; min-height:0; }
  [data-game="energy-defense"] [data-testid="energy-combat-viewport"] { flex:1; min-height:0; aspect-ratio:auto!important; }
  [data-game="energy-defense"] [data-testid="energy-question-column"] { display:flex; width:auto; max-width:none!important; min-height:0; }
  [data-game="energy-defense"] [data-testid="energy-console"] { flex:1; min-height:0; padding:14px; gap:10px; }
  [data-game="energy-defense"] [data-testid="energy-console"] > div:first-child { flex:1!important; min-height:0; }
  [data-game="energy-defense"] [data-testid="energy-console"] > div:first-child > div { flex:1; min-height:0; padding:0!important; }
  [data-game="energy-defense"] [data-testid="energy-inventory"] { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:1fr; gap:12px!important; flex:1; min-height:180px; }
  [data-game="energy-defense"] [data-testid^="energy-crystal-"] { width:100%!important; min-width:0!important; min-height:80px!important; padding:8px!important; gap:8px!important; flex-direction:column!important; }
  [data-game="energy-defense"] [data-testid^="energy-crystal-"] [dir="auto"] { font-size:24px!important; line-height:30px!important; }
  [data-game="energy-defense"] [data-testid^="energy-crystal-"] svg { width:27px; height:34px; }
  [data-game="energy-defense"] [data-testid="energy-fire"] { min-height:58px; }
  [data-game="planet-rescue"] [data-testid="rescue-page"] > div { flex:1; min-height:0; max-width:none; padding:12px 16px!important; gap:8px; }
  [data-game="planet-rescue"] :is([data-testid="rescue-header"],[data-testid="rescue-mode-bar"],[data-testid="rescue-mission"]) { margin:0!important; }
  [data-game="planet-rescue"] [data-testid="rescue-header"] { min-height:48px; }
  [data-game="planet-rescue"] [data-testid="rescue-mode-bar"] { padding:3px!important; }
  [data-game="planet-rescue"] [data-testid="rescue-workbench"] { flex:1; min-height:0; display:grid; grid-template-columns:minmax(0,1fr) 370px; grid-template-rows:auto auto minmax(0,1fr); gap:8px 12px; align-items:stretch; }
  [data-game="planet-rescue"] [data-testid="rescue-flight-column"] { display:contents; }
  [data-game="planet-rescue"] [data-testid="rescue-arena"] { grid-area:1 / 1 / 4 / 2; height:auto!important; min-height:320px; }
  [data-game="planet-rescue"] [data-testid="rescue-deck-heading"] { grid-area:1 / 2; margin:0; }
  [data-game="planet-rescue"] [data-testid="rescue-deck-heading"] + div { grid-area:2 / 2; gap:6px; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] { min-width:0; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div { padding:6px!important; gap:4px!important; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div > div:has(> svg) { width:28px; height:26px; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] svg { width:22px; height:22px; }
  [data-game="planet-rescue"] [data-testid="rescue-lab-column"] { grid-area:3 / 2; width:auto!important; min-width:0; min-height:0; }
  [data-game="planet-rescue"] :is([data-testid="rescue-pilot-note"],[data-testid="rescue-page-footer"],[data-testid="rescue-lab-footer"],[data-testid="rescue-panel-heading"]) { display:none; }
  [data-game="planet-rescue"] :is([data-testid="rescue-math-panel"],[data-testid="rescue-flight-panel"]) { flex:1; min-height:0; padding:14px!important; gap:8px; }
  [data-game="planet-rescue"] [data-testid="rescue-sources"] { padding-top:0; }
  [data-game="planet-rescue"] [data-testid^="rescue-source-values-"] { margin:3px 0!important; padding:0!important; min-height:0; }
  [data-game="planet-rescue"] [data-testid^="rescue-source-"] { padding:6px; }
  [data-game="planet-rescue"] [data-testid^="rescue-source-values-"] [dir="auto"] { font-size:20px!important; line-height:24px!important; }
  [data-game="planet-rescue"] :is([data-testid="rescue-task"],[data-testid="rescue-hint"],[data-testid="rescue-feedback"]) { margin:0; }
  [data-game="planet-rescue"] [data-testid="rescue-task"] > div:last-child { font-size:18px; line-height:24px; }
  [data-game="planet-rescue"] [data-testid="rescue-options"] { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:minmax(52px,1fr); gap:10px; flex:1; min-height:114px; margin:0; }
  [data-game="planet-rescue"] [data-testid="rescue-options"]:not(:has(> :nth-child(3))) { min-height:52px; }
  [data-game="planet-rescue"] [data-testid="rescue-options"] > div { width:100%!important; min-height:52px; }
  [data-game="planet-rescue"] [data-testid^="rescue-answer-"] { min-height:48px; }
  [data-game="planet-rescue"] [data-testid^="rescue-answer-"] [dir="auto"] { font-size:22px; line-height:28px; }
  [data-game="planet-rescue"] :is([data-testid="rescue-log"],[data-testid="rescue-frequency"],[data-testid="rescue-sum"]) { padding-block:3px; margin:0; }
  [data-game="planet-rescue"] :is([data-testid="rescue-fire"],[data-testid="rescue-next"]) { min-height:48px; margin:0; }
  [data-game="block-island"] [data-testid="island-play"] { flex:1; min-height:0; max-width:none!important; padding:12px!important; display:grid; grid-template-columns:minmax(0,1fr) 330px; grid-template-rows:auto auto minmax(0,1fr); gap:10px 12px; }
  [data-game="block-island"] [data-testid="island-header"] { grid-area:1 / 1 / 2 / 3; }
  [data-game="block-island"] [data-testid="island-goal"] { grid-area:2 / 2; padding:14px; min-height:80px; }
  [data-game="block-island"] [data-testid="island-world-frame"] { grid-area:2 / 1 / 4 / 2; min-height:0; border:0; border-radius:18px; }
  [data-game="block-island"] [data-testid="island-control-dock"] { grid-area:3 / 2; width:100%!important; max-width:none!important; align-self:start!important; max-height:100%; overflow:auto; gap:10px; padding:0 2px 3px; }
  [data-game="block-island"] [data-testid="island-inventory"] { padding:12px; gap:10px; }
  [data-game="block-island"] [data-testid="island-material-items"] > div { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
  [data-game="block-island"] button[data-testid^="island-material-"] { width:100%!important; height:80px!important; min-height:0; padding:6px 3px; }
  [data-game="block-island"] button[data-testid^="island-material-"] svg { width:40px; height:40px; }
  [data-game="block-island"] [data-testid="island-tools"] { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
  [data-game="block-island"] [data-testid="island-tools"] > button { width:100%!important; min-width:0; height:48px!important; }
  [data-game="block-island"] [data-testid="island-actions"] { margin:0; }
  [data-game="block-island"] [data-testid="island-check"] { min-height:52px; }
 }
}
@media (pointer:fine) and (max-height:820px) {
  [data-game="planet-rescue"] [data-testid="rescue-page"] > div { padding-block:8px!important; gap:5px; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div { display:grid; grid-template-columns:22px minmax(0,1fr); align-items:center; padding:4px!important; gap:2px!important; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div > div:first-child { grid-column:1 / -1; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div > div:has(> svg) { width:22px; height:22px; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div > div:nth-child(3) { font-size:12px; line-height:15px; }
  [data-game="planet-rescue"] [data-testid^="rescue-card-"] > div > div:last-child { display:none; }
  [data-game="planet-rescue"] [data-testid="rescue-hint"] { font-size:12px; line-height:16px; }
  [data-game="planet-rescue"] [data-testid="rescue-math-panel"] { padding:9px!important; gap:3px; }
  [data-game="planet-rescue"] [data-testid^="rescue-source-"] { padding:4px; }
  [data-game="planet-rescue"] [data-testid^="rescue-source-values-"] [dir="auto"] { font-size:17px!important; line-height:20px!important; }
  [data-game="planet-rescue"] [data-testid="rescue-equation"] { margin:0; padding:0; }
  [data-game="planet-rescue"] [data-testid="rescue-equation"] [dir="auto"] { font-size:17px!important; line-height:21px!important; }
  [data-game="planet-rescue"] [data-testid="rescue-log"] { padding-top:3px; gap:2px; }
  [data-game="planet-rescue"] [data-testid="rescue-log"] [dir="auto"] { font-size:10px; line-height:14px; }
  [data-game="planet-rescue"] [data-testid="rescue-options"] { gap:6px; }
  /* A second row can overlap the live feedback when the question includes an equation. */
  [data-game="planet-rescue"] [data-testid="rescue-options"]:has(> :nth-child(4)) { grid-template-columns:repeat(4,minmax(0,1fr)); min-height:52px; }
  [data-game="planet-rescue"] [data-testid="rescue-feedback"] { padding:6px; }
  [data-game="energy-defense"] [data-testid="energy-console"] { padding:9px; }
  [data-game="energy-defense"] [data-testid="energy-inventory"] { min-height:128px; gap:6px!important; }
  [data-game="energy-defense"] [data-testid^="energy-crystal-"] { min-height:60px!important; }
}
@media (pointer:fine) and (max-height:740px) {
  [data-game="planet-rescue"] :is([data-testid="rescue-fire"],[data-testid="rescue-next"]) > div { padding-block:8px!important; }
}
`;

// Keep the existing touch targets while giving wrapped questions more room.
export const RACE_LANDSCAPE_STYLES = `
@media (pointer: coarse) and (orientation: landscape) and (max-height: 450px) {
  [data-game="race-to-finish"] [data-testid="math-feedback-layer"] > div {
    padding-block: 4px;
  }

  [data-game="race-to-finish"] [data-testid="math-feedback-layer"] div:has(> [data-testid="math-prompt"]) {
    padding-block: 4px;
    row-gap: 4px;
  }
}
`;
