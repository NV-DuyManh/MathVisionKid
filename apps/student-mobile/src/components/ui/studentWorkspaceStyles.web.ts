import { STUDENT_WEB } from '../../constants/studentWebDesign';

const fractionField = '.student-workspace input:is([aria-label="Tử số câu trả lời"], [aria-label="Mẫu số câu trả lời"])';

export const studentWorkspaceStyles = `
  .student-workspace :is(button, a):focus-visible { outline:2px solid ${STUDENT_WEB.brand}; outline-offset:3px; }
  ${fractionField}:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 0;
    background-color: ${STUDENT_WEB.soft};
    box-shadow: inset 3px 0 ${STUDENT_WEB.primary};
  }
  @media (forced-colors: active) {
    ${fractionField}:focus-visible { outline-color: Highlight; }
  }
  .student-workspace, .student-workspace-main, .student-workspace-page {
    display:flex; flex:1; min-width:0; min-height:0;
  }
  .student-workspace { width:100%; max-width:100%; overflow:hidden; }
  .student-workspace-main { flex-direction:column; }
  .student-workspace-page { flex-direction:column; }
  .student-workspace-skip {
    position:absolute; z-index:5; left:12px; top:12px; transform:translateY(calc(-100% - 18px));
    background:white; padding:12px 16px; border-radius:12px; color:${STUDENT_WEB.primary};
  }
  .student-workspace-skip:focus { transform:none; }
  .student-workspace-rail, .student-workspace-topbar { display:none; }
  @media (min-width: ${STUDENT_WEB.workspaceBreakpoint}px) {
    .student-workspace { color:${STUDENT_WEB.ink}; font: 15px NunitoRegular, system-ui, sans-serif; }
    .student-workspace-rail { display:flex; flex:none; position:relative; z-index:4; }
    .student-workspace-sidebar {
      display:flex; flex-direction:column; flex:none; width:${STUDENT_WEB.sidebarWidth}px; box-sizing:border-box;
      padding:14px 0 0; color:white; transition:width 280ms cubic-bezier(.23,.8,.28,1);
      background:radial-gradient(ellipse 130% 46% at 94% 103%,#834AF4,transparent 71%),linear-gradient(160deg,${STUDENT_WEB.shellStart},#3A21AD 53%,${STUDENT_WEB.shellEnd});
    }
    .student-workspace-sidebar.is-collapsed { width:${STUDENT_WEB.sidebarCollapsedWidth}px; }
    .student-workspace-brand { display:flex; align-items:center; gap:6px; padding:0 16px; min-width:0; min-height:48px; margin-bottom:14px; font:16px NunitoBlack,system-ui,sans-serif; white-space:nowrap; transition:padding-inline 280ms cubic-bezier(.23,.8,.28,1); }
    .student-workspace-brand > span { flex:1; min-width:0; }
    .student-workspace-brand span span { color:#E5D9FF; }
    .student-workspace-brand small { display:block; margin-top:1px; color:#E5D9FF; font:11px NunitoSemiBold, system-ui, sans-serif; }
    .student-workspace-sidebar.is-collapsed .student-workspace-brand { padding-inline:24px; }
    .student-workspace-sidebar :is(.student-workspace-brand, nav a, .student-workspace-safety) > :first-child { flex:none; }
    .student-workspace-sidebar :is(.student-workspace-brand, nav a, .student-workspace-safety) > span:last-child {
      min-width:0; overflow:hidden; transition:opacity 170ms ease 50ms, transform 210ms ease, visibility 0s;
    }
    .student-workspace-sidebar.is-collapsed :is(.student-workspace-brand, nav a, .student-workspace-safety) > span:last-child {
      opacity:0; visibility:hidden; transform:translateX(-5px); transition-delay:0ms, 0ms, 170ms;
    }
    .student-workspace-sidebar a {
      display:flex; align-items:center; gap:12px; text-decoration:none; color:inherit; box-sizing:border-box;
      min-height:46px; border:1px solid transparent; border-radius:14px; font:15px NunitoBold, system-ui, sans-serif;
    }
    .student-workspace-toggle {
      position:absolute; z-index:1; top:16px; right:-22px; width:44px; height:44px; padding:0;
      display:grid; place-items:center; isolation:isolate; border:0; border-radius:50%; background:transparent; cursor:pointer;
    }
    .student-workspace-toggle::before {
      content:''; position:absolute; inset:4px; z-index:-1; border-radius:50%; border:1px solid #D2BFFA;
      background:#F8F3FF; box-shadow:0 2px 8px #27134D42;
    }
    .student-workspace-toggle-icon {
      display:flex; align-items:center; gap:1px; color:${STUDENT_WEB.primary}; transition:transform 220ms ease;
    }
    .student-workspace-toggle-icon::after {
      content:''; width:10px; height:2px; border-radius:1px; background:currentColor;
      box-shadow:0 -5px currentColor, 0 5px currentColor;
    }
    .student-workspace-toggle[aria-expanded="false"] .student-workspace-toggle-icon { transform:scaleX(-1); }
    .student-workspace-toggle:hover::before { background:#EDE2FF; }
    .student-workspace-toggle:active::before { background:#DDCDFA; }
    .student-workspace-sidebar-scroll { display:flex; flex:1; flex-direction:column; min-height:0; overflow-y:auto; overflow-x:hidden; padding:5px 14px 14px; }
    .student-workspace-sidebar nav { flex:none; padding-bottom:12px; }
    .student-workspace-sidebar nav a { padding:0 13px; margin-bottom:5px; white-space:nowrap; }
    .student-workspace-sidebar a:hover:not([aria-current="page"]) { background:#FFFFFF20; }
    .student-workspace-sidebar a[aria-current="page"] {
      background:linear-gradient(125deg,#9856F2,#6644D7); border-color:#C0A0FA; box-shadow:0 5px 14px #26126349,inset 0 2px 5px #FFFFFF26;
    }
    .student-workspace .student-workspace-rail :is(button, a):focus-visible { outline-color:${STUDENT_WEB.gold}; }
    .student-workspace-companion {
      flex:none; margin-top:auto; padding-top:10px; border-top:1px solid #FFFFFF35;
    }
    .student-workspace-companion .student-workspace-safety { width:100%; padding:6px 10px; min-height:44px; gap:9px; background:#FFFFFF14; border-color:#FFFFFF36; transition:padding-inline 280ms cubic-bezier(.23,.8,.28,1); }
    .student-workspace-safety > span:last-child { white-space:nowrap; }
    .student-workspace-safety strong, .student-workspace-safety small { display:block; }
    .student-workspace-safety strong { line-height:17px; color:${STUDENT_WEB.gold}; }
    .student-workspace-safety small { font-size:11px; line-height:14px; margin-top:2px; color:#F2E9FF; }
    .student-workspace-sidebar.is-collapsed .student-workspace-safety { padding-inline:13.5px; min-height:44px; }
    .student-workspace [data-student-secondary-header] { display:none; }
    .student-workspace-topbar {
      display:flex; z-index:3; align-items:center; justify-content:space-between; flex:none; gap:12px;
      min-height:64px; padding:0 ${STUDENT_WEB.pageGutter}px; background:#FBF9FF; border-bottom:1px solid ${STUDENT_WEB.border};
    }
    .student-workspace-search {
      display:flex; align-items:center; position:relative; gap:9px; padding:0 13px; min-height:44px; min-width:100px; width:min(410px,48%);
      border:1px solid ${STUDENT_WEB.border}; border-radius:24px; background:#F0EAFB; color:${STUDENT_WEB.primary};
    }
    .student-workspace-search:focus-within { border-color:${STUDENT_WEB.brand}; box-shadow:0 0 0 2px ${STUDENT_WEB.soft}; }
    .student-workspace-search input { font:inherit; color:${STUDENT_WEB.ink}; background:none; border:0; height:42px; width:100%; min-width:0; }
    .student-workspace-search input:focus-visible { outline:0; }
    .student-workspace-search kbd { background:${STUDENT_WEB.soft}; color:${STUDENT_WEB.muted}; border-radius:8px; font:12px NunitoBold,system-ui,sans-serif; white-space:nowrap; padding:3px 6px; }
    .student-workspace-tools, .student-workspace-stars { display:flex; align-items:center; gap:9px; }
    .student-workspace-tools { gap:12px; }
    .student-workspace-anchor { position:relative; }
    .student-workspace-icon, .student-workspace-stars {
      min-height:44px; box-sizing:border-box; border:0; cursor:pointer; color:${STUDENT_WEB.primary}; background:${STUDENT_WEB.soft};
      border-radius:24px; font:14px NunitoBold, system-ui, sans-serif;
    }
    .student-workspace-icon { display:grid; place-items:center; width:44px; text-decoration:none; background:transparent; }
    .student-workspace-stars { white-space:nowrap; padding:4px 13px; color:#724C00; background:#FFF3C6; text-decoration:none; }
    .student-workspace-icon:hover { background:#E7DCFF; }
    .student-workspace-popover {
      position:absolute; right:0; top:calc(100% + 10px); width:230px; padding:9px; border-radius:16px;
      border:1px solid ${STUDENT_WEB.border}; background:white; box-shadow:0 10px 32px #26136321; color:${STUDENT_WEB.ink};
    }
    .student-workspace-search-results { right:auto; left:0; width:min(360px, 52vw); }
    .student-workspace-popover a { display:flex; align-items:center; min-height:44px; border-radius:10px; padding:0 10px; color:${STUDENT_WEB.primary}; text-decoration:none; font-family:NunitoBold, system-ui, sans-serif; }
    .student-workspace-popover a:hover { background:${STUDENT_WEB.soft}; }
    .student-workspace-popover p, .student-workspace-popover strong { margin:8px 10px; }
  }
  .student-workspace [data-student-title-grid] {
    display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,175px),1fr));
  }
  .student-workspace [data-student-game-grid] {
    display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));
  }
  .student-workspace [data-student-game-catalog] { container:game-catalog / inline-size; }
  .student-workspace [data-student-game-overview] {
    display:grid; grid-template-columns:minmax(0,1fr); align-items:stretch;
  }
  .student-workspace [data-student-game-library] {
    display:grid; grid-template-columns:minmax(0,1fr); align-items:start; gap:18px;
  }
  .student-workspace [data-student-game-aside] {
    display:flex; min-height:0; height:408px;
  }
  .student-workspace [data-student-game-aside] > div { min-width:0; }
  .student-workspace [data-featured-game] { transition:box-shadow 160ms ease; }
  .student-workspace [data-featured-game]:hover { box-shadow:0 8px 24px #2D175414; }
  .student-workspace [data-featured-game]:hover [data-featured-cta] { background-color:#FFDA3E; }
  .student-workspace [data-game-leaderboard] [role="button"]:hover:not([aria-disabled="true"], [data-rank-guide-button]) { background-color:#F0EAFB; }
  .student-workspace [data-rank-guide-button]:is(:hover, :focus-visible) { background-color:#28105A55; border-radius:10px; }
  .student-workspace [data-rank-guide-button]:focus-visible { outline:2px solid #FFF; outline-offset:-4px; }
  .student-workspace [data-home-mascot="moving"] { animation:student-home-float 3.8s ease-in-out infinite; }
  @keyframes student-home-float { 50% { transform:translateY(-7px); } }
  @media (prefers-reduced-motion: reduce) {
    .student-workspace [data-home-mascot="moving"] { animation:none; }
  }
  .student-workspace [data-testid="game-leaderboard-rows"] { overscroll-behavior:contain; }
  .student-workspace [data-testid="game-leaderboard-rows"]:focus-visible {
    outline:2px solid ${STUDENT_WEB.primary}; outline-offset:3px; border-radius:4px;
  }
  @container game-catalog (min-width:600px) {
    .student-workspace [data-featured-game] { height:408px; }
    .student-workspace [data-featured-art] { flex:1; min-height:0; height:auto; }
    .student-workspace [data-featured-footer] { height:120px; flex:none; flex-direction:row; align-items:center; padding:18px 22px; gap:18px; }
    .student-workspace [data-featured-copy] { flex:1; }
    .student-workspace [data-featured-cta] { flex:none; }
  }
  @container game-catalog (min-width:850px) {
    .student-workspace [data-student-game-overview] { grid-template-columns:minmax(0,1.85fr) minmax(330px,1fr); }
    .student-workspace [data-student-game-overview] > div:first-child { height:408px; }
  }
  @container game-catalog (min-width:1000px) {
    .student-workspace [data-featured-footer] { height:108px; }
  }
  @media (min-width: ${STUDENT_WEB.workspaceBreakpoint}px) and (max-width: 1050px) {
    .student-workspace-brand { font-size:16px; gap:3px; }
    .student-workspace-search kbd { display:none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .student-workspace-sidebar, .student-workspace-sidebar.is-collapsed :is(.student-workspace-brand, nav a, .student-workspace-safety) > span:last-child,
    .student-workspace-sidebar :is(.student-workspace-brand, nav a, .student-workspace-safety) > span:last-child,
    .student-workspace-brand, .student-workspace-companion .student-workspace-safety, .student-workspace-toggle-icon,
    .student-workspace [data-featured-game] { transition:none; }
  }
`;
