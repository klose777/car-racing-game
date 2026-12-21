/* Small shared interface helper: a labelled row of options where one is selected. */
(function (root) {
  'use strict';
  let count = 0;

  /* options: list of values, or of [value, text key] when they differ */
  function choice(id, labelKey, options, value, onChange) {
    const name = `choice${++count}`, set = document.createElement('fieldset'), legend = document.createElement('legend'), row = document.createElement('div');
    const say = (el, key) => { el.dataset.i18n = key; el.textContent = root.I18n.t(key); return el; };
    row.className = 'choice';
    const inputs = options.map(o => {
      const [v, key] = Array.isArray(o) ? o : [o, o];
      const label = document.createElement('label'), input = document.createElement('input');
      Object.assign(input, { type: 'radio', name, value: v, checked: v === value });
      input.onchange = () => onChange(v);
      label.append(input, say(document.createElement('span'), key));
      row.append(label);
      return { v, input };
    });
    set.append(say(legend, labelKey), row);
    document.getElementById(id).replaceChildren(set);
    return {
      set(v) { for (const i of inputs) i.input.checked = i.v === v; },
      disable(off) { set.disabled = off; },
    };
  }

  root.UI = { choice };
})(window);
