export const viewTemplate = `<style>
   :host{display:block;flex:1;min-width:0;--row-height:var(--ha-view-sections-row-height,56px);--row-gap:var(--ha-view-sections-row-gap,24px);--column-gap:var(--ha-view-sections-column-gap,32px);--column-max-width:var(--ha-view-sections-column-max-width,500px);--column-min-width:var(--ha-view-sections-column-min-width,320px)}
   .wrapper{box-sizing:content-box;max-width:calc(var(--count, 1) * var(--column-max-width) + (var(--count, 1) - 1) * var(--column-gap));padding:0 var(--column-gap);margin:0 auto}
   hui-view-header{display:block;padding-top:var(--row-gap)}hui-view-footer{display:block}
   .fallback{padding-top:var(--row-gap)}.fallback h1{font-size:var(--ha-font-size-2xl,24px);font-weight:400;margin:0 0 12px}.badges{display:flex;gap:8px;flex-wrap:wrap}
   .columns{display:grid;grid-template-columns:repeat(var(--count,1),minmax(0,1fr));gap:var(--column-gap);align-items:start;padding:var(--row-gap) 0}
   .column{display:flex;flex-direction:column;gap:var(--section-gap,24px);min-width:0}
   :host([editing]) .columns{align-items:stretch}
   :host([editing]) .column{min-height:100px;position:relative}
   .lane{display:flex;flex-direction:column;gap:var(--section-gap,24px);min-width:0}
   .lane>ha-sortable{display:block;min-width:0}
   :host([editing]) .column:empty{min-height:64px;border:1px dashed var(--divider-color);border-radius:var(--ha-section-border-radius,16px)}
   :host([sorting]) .column{min-height:100px}
   .section.sortable-ghost{box-shadow:0 0 0 2px var(--primary-color);background:rgba(var(--rgb-primary-color),.25);opacity:.4}
   .section.sortable-drag{background:var(--card-background-color);box-shadow:0 4px 8px #00000026;cursor:grabbing}
   .drag-fallback{touch-action:none;cursor:grab}
   .section-controls button{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:5px;min-width:32px;min-height:32px}
   .section-controls button ha-icon{--mdc-icon-size:20px}
   .layout-toolbar{display:none;justify-content:flex-end;margin-top:8px}
   :host([editing]) .layout-toolbar{display:flex}
   .layout-action{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:20px;padding:10px 16px;font:inherit;cursor:pointer;background:var(--secondary-background-color);color:var(--primary-text-color)}
   .layout-action.primary{background:var(--primary-color);color:var(--text-primary-color,#fff)}
   .layout-action:disabled,.layout-icon:disabled{opacity:.4;cursor:default}
   .layout-action ha-icon,.layout-icon ha-icon{--mdc-icon-size:20px}
   .layout-dialog{box-sizing:border-box;width:min(860px,calc(100vw - 28px));max-width:860px;max-height:calc(100dvh - 32px);padding:0;border:0;border-radius:var(--ha-border-radius-xl,24px);background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 16px 48px #0005;overflow:auto}
   .layout-dialog::backdrop{background:#0008}
   .layout-head,.layout-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 24px}
   .layout-head h2{font-size:20px;font-weight:500;margin:0}
   .layout-body{padding:0 24px 20px;display:flex;flex-direction:column;gap:16px}
   .layout-tabs{display:flex;gap:4px;background:var(--secondary-background-color);border-radius:24px;padding:4px}
   .layout-tabs button{flex:1;border:0;padding:10px 4px;border-radius:20px;color:var(--secondary-text-color);background:transparent;font:inherit;cursor:pointer}
   .layout-tabs button[aria-pressed="true"]{background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 1px 4px #0002;font-weight:500}
   .layout-summary{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
   .layout-summary span,.layout-hint{color:var(--secondary-text-color);font-size:13px}
   .layout-count{display:flex;align-items:center;gap:8px}
   .layout-count select{font:inherit;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color);padding:6px 8px;border-radius:8px}
   .layout-board{display:grid;grid-template-columns:repeat(var(--draft-count,3),minmax(165px,1fr));gap:12px;overflow-x:auto;padding:3px 2px 8px}
   .layout-lane{border:1px solid var(--divider-color);border-radius:16px;padding:10px;min-width:0;background:var(--secondary-background-color)}
   .layout-lane-head{display:flex;align-items:center;gap:2px;font-size:12px;font-weight:500;margin-bottom:8px}
   .layout-lane-head span{flex:1}
   .layout-icon{display:inline-flex;align-items:center;justify-content:center;min-width:30px;min-height:32px;border:0;background:transparent;color:var(--secondary-text-color);cursor:pointer;border-radius:8px;padding:3px}
   .layout-list{display:flex;flex-direction:column;gap:8px;min-height:92px}
   .layout-list:empty:after{content:"Drop sections here";color:var(--secondary-text-color);font-size:12px;padding:16px 4px;text-align:center;pointer-events:none}
   .layout-item{display:flex;flex-direction:column;gap:6px;border:1px solid var(--divider-color);border-radius:12px;padding:8px;background:var(--card-background-color);min-width:0}
   .layout-item-top{display:flex;align-items:center;gap:6px;min-width:0}
   .layout-item-title{font-size:13px;overflow-wrap:anywhere;flex:1}
   .layout-handle{cursor:grab;touch-action:none}
   .layout-item-controls{display:flex;justify-content:space-between;gap:2px}
   .layout-item-controls .layout-icon{min-width:26px;min-height:28px}
   .layout-error{color:var(--error-color);font-size:13px;min-height:0}
   .layout-error:empty{display:none}
   .compat-report{font-size:13px;color:var(--secondary-text-color)}.compat-report summary{cursor:pointer;padding:6px 0}.compat-report dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;margin:10px 0}.compat-report dt,.compat-report dd{margin:0;overflow-wrap:anywhere}.compat-report dd{text-align:right}.compat-report .compat-detail{grid-column:1/-1;font-size:12px;margin-bottom:4px}.compat-report .compat-actions{display:flex;flex-wrap:wrap;gap:8px}.compat-report [data-state="ready"]{color:var(--success-color,var(--primary-text-color))}.compat-report [data-state="incompatible"],.compat-report [data-state="failed"]{color:var(--error-color)}.compat-warning{font-size:13px;color:var(--secondary-text-color);margin-top:8px}.compat-warning:empty{display:none}
   .layout-actions{border-top:1px solid var(--divider-color);justify-content:flex-end}
   .layout-dialog .sortable-ghost{opacity:.4;outline:2px solid var(--primary-color)}
   @media(max-width:600px){.layout-body{padding:0 14px 14px}.layout-head,.layout-actions{padding:16px 14px}.layout-board{grid-template-columns:repeat(var(--draft-count,3),minmax(150px,1fr))}}
   .column-add{display:none;position:relative;outline:none;background:none;cursor:pointer;border-radius:var(--ha-section-border-radius,var(--ha-border-radius-xl));border:2px dashed var(--primary-color);order:1;height:calc(var(--row-height) + 2 * (var(--row-gap) + 2px));padding:8px;box-sizing:border-box;width:100%;margin-top:36px;--ha-ripple-color:var(--primary-color);--ha-ripple-hover-opacity:.04;--ha-ripple-pressed-opacity:.12}
   :host([editing]) .column-add{display:block}
   .column-add:focus{border:2px solid var(--primary-color)}
   .column-add:disabled{cursor:default;opacity:.5}
   .column-add .add-section-label{display:none}
   .column-add[data-fallback] .add-section-label{display:block;font:inherit;color:var(--primary-text-color)}
   .column-add[data-fallback] ha-svg-icon{display:none}
   .section{min-width:0;border-radius:var(--ha-section-border-radius,var(--ha-border-radius-xl,16px))}
   .section:has(hui-section[hidden]){display:none}
   .section-controls{display:none;align-items:center;gap:8px;padding:4px 0}.section-controls select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:5px}
   :host([editing]) .section-controls{display:flex}
   .footer{min-width:0}.notice{color:var(--secondary-text-color);font-size:12px}.notice:empty{display:none}
   [hidden]{display:none!important}
   @media(max-width:600px){:host{--column-gap:var(--ha-view-sections-narrow-column-gap,8px)}}
   </style><main class="wrapper"><div class="header"></div><div class="fallback"><h1></h1><div class="badges"></div></div><div class="notice" role="status"></div><div class="compat-warning" role="status"></div><div class="columns"></div><div class="native-footer"></div><div class="footer"></div></main>`;
