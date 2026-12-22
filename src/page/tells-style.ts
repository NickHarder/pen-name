/**
 * The stylesheet of the tells list, in the family's tokens with Pen Name's teal. The page panel
 * puts it in its closed shadow root; the writing pad puts it in its own page.
 */
export const TELLS_STYLESHEET = `
.pen-name {
  --ground: #f5f1e8; --card: #ffffff; --ink: #1f2430; --muted: #666a76; --hairline: #e4ded1;
  --accent: #0f6273; --on-accent: #ffffff; --bright: #86d0db; --tint: #e2f2f4;
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--ink);
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  .pen-name {
    --ground: #141a28; --card: #1b2233; --ink: #f5f1e8; --muted: #a9adb8; --hairline: #2a3142;
    --accent: #86d0db; --on-accent: #141a28; --bright: #86d0db; --tint: #1d3640;
  }
}
.pen-name button { font: inherit; cursor: pointer; }
.pen-name button:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
.meter { display: grid; gap: 4px; }
.meter-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.meter-level { font-weight: 700; font-size: 14px; }
.meter-count { color: var(--muted); font-size: 12px; }
.meter-bar { height: 6px; border-radius: 3px; background: var(--hairline); overflow: hidden; }
.meter-fill { height: 100%; border-radius: 3px; background: var(--accent); }
.honesty { color: var(--muted); font-size: 12px; margin: 0; }
.list { display: grid; gap: 6px; }
.group { display: grid; gap: 6px; }
.group-name {
  margin: 6px 0 0; padding: 0; border: 0; font-size: 11px; font-weight: 700; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--muted);
}
.tells { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.tell {
  display: grid; gap: 2px; align-items: start;
  background: var(--card); border: 1px solid var(--hairline); border-radius: 8px; padding: 7px 10px;
}
.tell-label { font-weight: 600; overflow-wrap: anywhere; }
.tell-why, .tell-where { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
.tell-where mark { background: var(--tint); color: inherit; box-shadow: inset 0 -2px 0 var(--accent); border-radius: 2px; }
.badge {
  display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 8px; font-size: 11px;
  font-weight: 600; background: var(--tint); color: var(--accent); vertical-align: 1px;
}
.fix {
  justify-self: start; margin-top: 4px; max-width: 100%; overflow-wrap: anywhere; text-align: left;
  min-height: 24px; border-radius: 14px; padding: 2px 10px; border: 1px solid var(--accent);
  background: transparent; color: var(--accent); font-size: 12px;
}
.fix:hover { background: var(--tint); }
.empty { color: var(--muted); margin: 0; }
.problem { margin: 0; padding: 7px 10px; border: 1px solid var(--accent); border-radius: 8px; background: var(--card); }
.primary, .secondary {
  min-height: 28px; border-radius: 16px; padding: 5px 12px; border: 1px solid var(--accent);
}
.primary { background: var(--accent); color: var(--on-accent); }
.secondary { background: transparent; color: var(--accent); }
.primary:disabled, .secondary:disabled { opacity: 0.45; cursor: default; }
`;
